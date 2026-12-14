import { execFile } from 'node:child_process';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { displayPath } from './text.js';
import type { Corpus, SourceFile } from './types.js';

const IGNORED_DIRS = new Set([
  'node_modules', '.git', 'dist', 'vendor', '.venv', 'venv', '__pycache__',
  '.next', '.nuxt', 'coverage', '.gradle', '.idea', '.vscode', '.terraform', '.archsutra', 'graphify-out',
]);

/** These names often hold real source or scripts. They are skipped only when something shows they are build output. */
const BUILD_DIRS: Record<string, RegExp> = {
  target: /^(Cargo\.toml|pom\.xml|build\.sbt)$/,
  bin: /\.(cs|fs|vb)proj$/,
  obj: /\.(cs|fs|vb)proj$/,
  build: /^(build\.gradle(\.kts)?|CMakeLists\.txt)$/,
  out: /^(build\.gradle(\.kts)?|CMakeLists\.txt)$/,
};

const BINARY_EXT = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.webp', '.ico', '.pdf', '.zip', '.gz', '.tgz', '.tar', '.7z', '.jar',
  '.class', '.exe', '.dll', '.so', '.dylib', '.woff', '.woff2', '.ttf', '.eot', '.mp3', '.mp4', '.mov',
  '.bin', '.lock', '.map', '.wasm', '.pyc',
]);

/** Windows refuses paths over 260 characters unless they carry the extended-length prefix. */
export function fsPath(p: string): string {
  if (process.platform !== 'win32' || p.length < 240 || p.startsWith('\\\\?\\')) return p;
  const abs = path.resolve(p);
  return abs.startsWith('\\\\') ? `\\\\?\\UNC\\${abs.slice(2)}` : `\\\\?\\${abs}`;
}

export interface WalkOptions {
  maxFiles?: number;
  maxFileBytes?: number;
  timeBudgetMs?: number;
  /** Cap on the summed size of files to scan; bounds memory and scan time. */
  maxTotalBytes?: number;
  /** Globs; when given, only matching files are scanned. */
  include?: string[];
  /** Globs to leave out, added to .archsutraignore. */
  exclude?: string[];
  /** Also leave out what git ignores (needs git and a repository). */
  respectGitignore?: boolean;
  /** Called with the running file count. The walk stays streaming either way. */
  onProgress?: (scanned: number) => void;
}

const MAX_SKIPPED_LISTED = 200;

function toPosix(p: string): string {
  return p.split(path.sep).join('/');
}

/** Resolve a path and make sure it stays inside root (defends against traversal). */
export function safeJoin(root: string, rel: string): string {
  const abs = path.resolve(root, rel);
  const r = path.resolve(root);
  if (abs !== r && !abs.startsWith(r + path.sep)) throw new Error(`Path escapes root: ${rel}`);
  return abs;
}

export interface Glob {
  test(path: string): boolean;
}

/**
 * Small gitignore-style glob: `*` and `?` stay inside one segment, `**` crosses segments. A pattern
 * without a slash matches at any depth; a matching directory covers everything under it.
 * It walks all positions at once instead of building a regular expression: patterns come from the
 * scanned repository, and many stars made a backtracking expression run for minutes.
 */
export function compileGlob(glob: string): Glob {
  const g = glob.replace(/\\/g, '/').replace(/^\.?\//, '').replace(/\/$/, '');
  const tokens = g.replace(/\*{3,}/g, '**').split(/(\*\*\/|\*\*|\*|\?)/).flatMap((t) => (t.startsWith('*') || t === '?' ? [t] : [...t]));
  const anchored = g.includes('/');
  const end = tokens.length;
  return {
    test(path: string): boolean {
      // A state is a token index; a negative one (-k-1) means "inside the **/ at index k".
      let states = new Set<number>();
      const add = (set: Set<number>, k: number): void => {
        if (set.has(k)) return;
        set.add(k);
        if (k >= 0 && (tokens[k] === '*' || tokens[k] === '**' || tokens[k] === '**/')) add(set, k + 1);
      };
      add(states, 0);
      for (const c of path) {
        if (states.has(end) && c === '/') return true;
        const next = new Set<number>();
        for (const k of states) {
          const at = k < 0 ? -k - 1 : k;
          const t = tokens[at];
          if (k < 0 || t === '**/') {
            add(next, -at - 1);
            if (c === '/') add(next, at + 1);
          } else if (t === '**') add(next, k);
          else if (t === '*') {
            if (c !== '/') add(next, k);
          } else if (t === '?' ? c !== '/' : t === c) add(next, k + 1);
        }
        if (!anchored && c === '/') add(next, 0);
        if (!next.size && anchored) return false;
        states = next;
      }
      return states.has(end);
    },
  };
}

async function ignoreFile(root: string, name: string): Promise<string[]> {
  try {
    return (await fs.readFile(path.join(root, name), 'utf8')).split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#') && !l.startsWith('!'));
  } catch {
    return [];
  }
}

async function gitIgnored(root: string): Promise<string[]> {
  return new Promise((resolve, reject) => {
    execFile('git', ['-C', root, 'ls-files', '--others', '--ignored', '--exclude-standard', '--directory', '-z'], { maxBuffer: 64 * 1024 * 1024 }, (err, stdout) => {
      if (err) reject(new Error('--respect-gitignore needs git and a git repository.'));
      else resolve(stdout.split('\0').filter(Boolean).map((p) => p.replace(/\/$/, '')));
    });
  });
}

/** The folder a file is accounted to in coverage and sampling. */
function bucketOf(rel: string): string {
  const parts = rel.split('/');
  if (parts.length === 1) return '(root)';
  return /^(packages|apps|services|libs|modules|internal|cmd|src)$/.test(parts[0]) && parts.length > 2 ? `${parts[0]}/${parts[1]}` : parts[0];
}

/**
 * Bounded, symlink-safe repository walk. Never follows symlinks, never reads file contents (only ignore files).
 * It lists the tree first and then takes files folder by folder in turn, so a limit never silently
 * drops the folders that sort last.
 */
export async function walk(root: string, opts: WalkOptions = {}): Promise<Corpus> {
  const limits = {
    maxFiles: opts.maxFiles ?? 5000,
    maxFileBytes: opts.maxFileBytes ?? 512 * 1024,
    timeBudgetMs: opts.timeBudgetMs ?? 15000,
    maxTotalBytes: opts.maxTotalBytes ?? 120 * 1024 * 1024,
  };
  const start = Date.now();
  const absRoot = path.resolve(root);
  const skipped = { ignoredDirs: 0, tooLarge: 0, binary: 0, symlinks: 0, overBudget: 0, excluded: 0 };
  const skippedPaths: { path: string; reason: string }[] = [];
  const note = (rel: string, reason: string): void => {
    if (skippedPaths.length < MAX_SKIPPED_LISTED) skippedPaths.push({ path: rel, reason });
  };
  let truncated = false;
  const expired = (): boolean => Date.now() - start > limits.timeBudgetMs;

  const exclude = [...(await ignoreFile(absRoot, '.archsutraignore')), ...(opts.exclude ?? [])].map(compileGlob);
  const include = (opts.include ?? []).map(compileGlob);
  const gitignore = new Set((await ignoreFile(absRoot, '.gitignore')).map((l) => l.replace(/^\//, '').replace(/\/$/, '')));
  const fromGit = new Set(opts.respectGitignore ? await gitIgnored(absRoot) : []);
  const buckets = new Map<string, { rel: string; abs: string; ext: string }[]>();

  async function list(dir: string): Promise<void> {
    let entries;
    try {
      entries = await fs.readdir(fsPath(dir), { withFileTypes: true });
    } catch {
      note(toPosix(path.relative(absRoot, dir)) || '.', 'unreadable directory');
      return;
    }
    entries.sort((a, b) => a.name.localeCompare(b.name));
    for (const e of entries) {
      if (expired()) {
        truncated = true;
        skipped.overBudget++;
        return;
      }
      const abs = path.join(dir, e.name);
      const rel = displayPath(toPosix(path.relative(absRoot, abs)));
      if (e.isSymbolicLink()) {
        skipped.symlinks++;
        note(rel, 'symbolic link');
        continue;
      }
      const isDir = e.isDirectory();
      if (isDir) {
        const marker = BUILD_DIRS[e.name];
        if (IGNORED_DIRS.has(e.name) || (marker && (gitignore.has(e.name) || gitignore.has(rel) || entries.some((x) => x.isFile() && marker.test(x.name))))) {
          skipped.ignoredDirs++;
          note(rel, 'ignored directory');
          continue;
        }
      }
      if (fromGit.has(rel) || exclude.some((x) => x.test(rel))) {
        skipped.excluded++;
        note(rel, 'excluded');
        continue;
      }
      if (isDir) {
        await list(abs);
        continue;
      }
      if (!e.isFile()) continue;
      if (include.length && !include.some((x) => x.test(rel))) {
        skipped.excluded++;
        continue;
      }
      const ext = path.extname(e.name).toLowerCase();
      if (BINARY_EXT.has(ext)) {
        skipped.binary++;
        continue;
      }
      const key = bucketOf(rel);
      let bucket = buckets.get(key);
      if (!bucket) buckets.set(key, (bucket = []));
      bucket.push({ rel, abs, ext });
    }
  }

  await list(absRoot);

  const files: SourceFile[] = [];
  const taken = new Map<string, number>();
  const queues = [...buckets].sort((a, b) => a[0].localeCompare(b[0]));
  let totalBytes = 0;
  const deadline = Date.now() + limits.timeBudgetMs;
  for (let round = 0; queues.some(([, q]) => round < q.length); round++) {
    for (const [name, q] of queues) {
      const f = q[round];
      if (!f) continue;
      if (files.length >= limits.maxFiles || Date.now() > deadline) {
        truncated = true;
        skipped.overBudget++;
        continue;
      }
      let size: number;
      try {
        size = (await fs.stat(fsPath(f.abs))).size;
      } catch {
        note(f.rel, 'unreadable file');
        continue;
      }
      if (size > limits.maxFileBytes) {
        skipped.tooLarge++;
        note(f.rel, 'larger than the per-file limit');
        continue;
      }
      if (totalBytes + size > limits.maxTotalBytes) {
        truncated = true;
        skipped.overBudget++;
        note(f.rel, 'total size limit');
        continue;
      }
      totalBytes += size;
      files.push({ ...f, size });
      opts.onProgress?.(files.length);
      taken.set(name, (taken.get(name) ?? 0) + 1);
    }
  }
  files.sort((a, b) => a.rel.localeCompare(b.rel));
  const folders = queues.map(([name, q]) => ({ name, scanned: taken.get(name) ?? 0, total: q.length }));
  return { root: absRoot, files, skipped, skippedPaths, folders, limits, truncated };
}

const textCache = new Map<string, string[] | null>();
const CACHE_LIMIT_BYTES = 160 * 1024 * 1024;
let cachedBytes = 0;

/** UTF-16 without a BOM: mostly ASCII, so one byte of each pair is zero. Anything else with a NUL stays binary. */
function decodeBomless(buf: Buffer): string | null {
  const pairs = Math.min(buf.length >> 1, 4096);
  if (pairs < 4) return null;
  let evenZero = 0;
  let oddZero = 0;
  for (let i = 0; i < pairs; i++) {
    if (buf[2 * i] === 0) evenZero++;
    if (buf[2 * i + 1] === 0) oddZero++;
  }
  const mostly = (n: number): boolean => n >= pairs * 0.5;
  if (mostly(oddZero) && evenZero === 0) return buf.toString('utf16le');
  if (mostly(evenZero) && oddZero === 0) return Buffer.from(buf.subarray(0, buf.length - (buf.length % 2))).swap16().toString('utf16le');
  return null;
}

/** UTF-16 with a BOM becomes text. UTF-16 without a BOM is detected by decodeBomless. */
function decodeText(buf: Buffer): string | null {
  if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe) {
    const text = buf.toString('utf16le');
    return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  }
  if (buf.length >= 2 && buf[0] === 0xfe && buf[1] === 0xff) {
    const even = buf.length - (buf.length % 2);
    const swapped = Buffer.allocUnsafe(even);
    for (let i = 0; i + 1 < even; i += 2) {
      swapped[i] = buf[i + 1];
      swapped[i + 1] = buf[i];
    }
    const text = swapped.toString('utf16le');
    return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  }
  if (buf.includes(0)) return decodeBomless(buf);
  let text = buf.toString('utf8');
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
  return text;
}

/** Read a file as lines. Returns null for binary content or read errors. UTF-16 text is not treated as binary. */
export async function readLines(file: SourceFile): Promise<string[] | null> {
  if (textCache.has(file.abs)) return textCache.get(file.abs)!;
  let out: string[] | null = null;
  try {
    const text = decodeText(await fs.readFile(fsPath(file.abs)));
    out = text === null ? null : text.split(/\r?\n/);
  } catch {
    out = null;
  }
  if (cachedBytes + file.size <= CACHE_LIMIT_BYTES) {
    textCache.set(file.abs, out);
    cachedBytes += file.size;
  }
  return out;
}

export function clearTextCache(): void {
  textCache.clear();
  cachedBytes = 0;
}

export async function exists(p: string): Promise<boolean> {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}
