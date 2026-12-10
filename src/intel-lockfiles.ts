// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah

import path from 'node:path';

/** Ecosystem names follow OSV so a bundle can be matched without a mapping table. */
export type Ecosystem = 'npm' | 'PyPI' | 'Go' | 'crates.io' | 'RubyGems' | 'Packagist' | 'NuGet' | 'Maven' | 'GitHub Actions';

export interface Pkg {
  ecosystem: Ecosystem;
  name: string;
  version: string;
  purl: string;
  /** Repository-relative path of the file the package came from. */
  file: string;
  line?: number;
  direct?: boolean;
  /** npm: false when the lockfile entry has no integrity hash. */
  integrity?: boolean;
  resolved?: string;
  installScript?: boolean;
  licence?: string;
}

export interface ParseResult {
  pkgs: Pkg[];
  /** Entries that name a package but no exact version, so they cannot be matched. */
  unresolved: { name: string; spec: string; file: string; line?: number }[];
}

const EMPTY = (): ParseResult => ({ pkgs: [], unresolved: [] });

/** Lockfile and manifest names this module can read, with the parser used. */
export const SUPPORTED_FILES: readonly { pattern: RegExp; ecosystem: Ecosystem; kind: string }[] = [
  { pattern: /(^|\/)package-lock\.json$/, ecosystem: 'npm', kind: 'package-lock.json' },
  { pattern: /(^|\/)npm-shrinkwrap\.json$/, ecosystem: 'npm', kind: 'package-lock.json' },
  { pattern: /(^|\/)yarn\.lock$/, ecosystem: 'npm', kind: 'yarn.lock' },
  { pattern: /(^|\/)pnpm-lock\.yaml$/, ecosystem: 'npm', kind: 'pnpm-lock.yaml' },
  { pattern: /(^|\/)requirements[\w.-]*\.txt$/, ecosystem: 'PyPI', kind: 'requirements.txt' },
  { pattern: /(^|\/)Pipfile\.lock$/, ecosystem: 'PyPI', kind: 'Pipfile.lock' },
  { pattern: /(^|\/)(poetry|uv)\.lock$/, ecosystem: 'PyPI', kind: 'toml-lock' },
  { pattern: /(^|\/)go\.mod$/, ecosystem: 'Go', kind: 'go.mod' },
  { pattern: /(^|\/)Cargo\.lock$/, ecosystem: 'crates.io', kind: 'toml-lock' },
  { pattern: /(^|\/)Gemfile\.lock$/, ecosystem: 'RubyGems', kind: 'Gemfile.lock' },
  { pattern: /(^|\/)composer\.lock$/, ecosystem: 'Packagist', kind: 'composer.lock' },
  { pattern: /(^|\/)packages\.lock\.json$/, ecosystem: 'NuGet', kind: 'packages.lock.json' },
  { pattern: /(^|\/)pom\.xml$/, ecosystem: 'Maven', kind: 'pom.xml' },
  { pattern: /(^|\/)\.github\/workflows\/[^/]+\.ya?ml$/, ecosystem: 'GitHub Actions', kind: 'workflow' },
];

export function purlFor(ecosystem: Ecosystem, name: string, version: string): string {
  const v = encodeURIComponent(version).replace(/%2B/g, '+');
  const enc = (s: string): string => s.split('/').map((p) => encodeURIComponent(p)).join('/');
  switch (ecosystem) {
    case 'npm': return `pkg:npm/${enc(name)}@${v}`;
    case 'PyPI': return `pkg:pypi/${enc(name.toLowerCase().replace(/_/g, '-'))}@${v}`;
    case 'Go': return `pkg:golang/${enc(name)}@${v}`;
    case 'crates.io': return `pkg:cargo/${enc(name)}@${v}`;
    case 'RubyGems': return `pkg:gem/${enc(name)}@${v}`;
    case 'Packagist': return `pkg:composer/${enc(name)}@${v}`;
    case 'NuGet': return `pkg:nuget/${enc(name)}@${v}`;
    case 'Maven': return `pkg:maven/${enc(name.replace(':', '/'))}@${v}`;
    case 'GitHub Actions': return `pkg:githubactions/${enc(name)}@${v}`;
  }
}

function mk(ecosystem: Ecosystem, name: string, version: string, file: string, extra: Partial<Pkg> = {}): Pkg {
  return { ecosystem, name, version, purl: purlFor(ecosystem, name, version), file, ...extra };
}

function parseJson(text: string): Record<string, unknown> | undefined {
  try {
    const value: unknown = JSON.parse(text);
    return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : undefined;
  } catch {
    return undefined;
  }
}

const str = (v: unknown): string | undefined => (typeof v === 'string' ? v : undefined);

export function parsePackageLock(text: string, file: string): ParseResult {
  const res = EMPTY();
  const json = parseJson(text);
  if (!json) return res;
  const root = (json.packages as Record<string, Record<string, unknown>> | undefined)?.[''];
  const rootDeps = new Set([...Object.keys((root?.dependencies as object) ?? {}), ...Object.keys((root?.devDependencies as object) ?? {}), ...Object.keys((root?.optionalDependencies as object) ?? {})]);
  const packages = json.packages as Record<string, Record<string, unknown>> | undefined;
  if (packages) {
    for (const [key, entry] of Object.entries(packages)) {
      if (key === '' || entry.link === true) continue;
      const idx = key.lastIndexOf('node_modules/');
      const name = str(entry.name) ?? (idx >= 0 ? key.slice(idx + 'node_modules/'.length) : undefined);
      const version = str(entry.version);
      if (!name || !version) continue;
      res.pkgs.push(mk('npm', name, version, file, {
        direct: key === `node_modules/${name}` && rootDeps.has(name),
        integrity: typeof entry.integrity === 'string',
        resolved: str(entry.resolved),
        installScript: entry.hasInstallScript === true,
        licence: str(entry.license),
      }));
    }
    return res;
  }
  const walkV1 = (deps: Record<string, Record<string, unknown>> | undefined, top: boolean): void => {
    for (const [name, entry] of Object.entries(deps ?? {})) {
      const version = str(entry.version);
      if (version) res.pkgs.push(mk('npm', name, version, file, { direct: top, integrity: typeof entry.integrity === 'string', resolved: str(entry.resolved) }));
      walkV1(entry.dependencies as Record<string, Record<string, unknown>> | undefined, false);
    }
  };
  walkV1(json.dependencies as Record<string, Record<string, unknown>> | undefined, true);
  return res;
}

export function parseYarnLock(text: string, file: string): ParseResult {
  const res = EMPTY();
  const lines = text.split(/\r?\n/);
  let header: { name: string; line: number } | undefined;
  let current: Pkg | undefined;
  const flush = (): void => {
    if (current) res.pkgs.push(current);
    current = undefined;
  };
  lines.forEach((raw, i) => {
    if (/^\S.*:\s*$/.test(raw) && !raw.startsWith('#')) {
      flush();
      const first = raw.replace(/:\s*$/, '').split(',')[0].trim().replace(/^"|"$/g, '');
      const at = first.indexOf('@', 1);
      header = at > 0 ? { name: first.slice(0, at), line: i + 1 } : undefined;
      return;
    }
    if (!header) return;
    const v = /^\s+version:?\s+"?([^"\s]+)"?\s*$/.exec(raw);
    if (v) {
      current = mk('npm', header.name, v[1], file, { line: header.line, integrity: false });
      return;
    }
    if (current && /^\s+(?:integrity|checksum):?\s+\S+/.test(raw)) current.integrity = true;
    const r = /^\s+resolved:?\s+"?([^"\s]+)"?/.exec(raw);
    if (current && r) current.resolved = r[1];
  });
  flush();
  return res;
}

export function parsePnpmLock(text: string, file: string): ParseResult {
  const res = EMPTY();
  const seen = new Set<string>();
  let inPackages = false;
  text.split(/\r?\n/).forEach((raw, i) => {
    if (/^\S/.test(raw)) inPackages = /^packages:\s*$/.test(raw);
    if (!inPackages) return;
    const modern = /^ {2}'?\/?((?:@[^/@'\s]+\/)?[^@'\s/]+)@(\d[^:'(\s]*)/.exec(raw);
    const legacy = /^ {2}'?\/((?:@[^/\s]+\/)?[^/\s]+)\/(\d[^:'(_\s]*)/.exec(raw);
    const m = modern ?? legacy;
    if (!m || seen.has(`${m[1]}@${m[2]}`)) return;
    seen.add(`${m[1]}@${m[2]}`);
    res.pkgs.push(mk('npm', m[1], m[2], file, { line: i + 1, integrity: true }));
  });
  return res;
}

export function parseRequirements(text: string, file: string): ParseResult {
  const res = EMPTY();
  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.replace(/\s+#.*$/, '').replace(/\s+--hash=\S+/g, '').trim();
    if (!line || line.startsWith('#') || line.startsWith('-')) return;
    const exact = /^([A-Za-z0-9][A-Za-z0-9._-]*)(?:\[[^\]]*\])?\s*===?\s*([A-Za-z0-9][A-Za-z0-9._+!-]*)/.exec(line);
    if (exact) res.pkgs.push(mk('PyPI', exact[1], exact[2], file, { line: i + 1, direct: true }));
    else {
      const loose = /^([A-Za-z0-9][A-Za-z0-9._-]*)(?:\[[^\]]*\])?\s*(.*)$/.exec(line);
      if (loose) res.unresolved.push({ name: loose[1], spec: loose[2] || '(any version)', file, line: i + 1 });
    }
  });
  return res;
}

export function parsePipfileLock(text: string, file: string): ParseResult {
  const res = EMPTY();
  const json = parseJson(text);
  if (!json) return res;
  for (const section of ['default', 'develop']) {
    for (const [name, entry] of Object.entries((json[section] as Record<string, Record<string, unknown>>) ?? {})) {
      const v = /^==\s*(.+)$/.exec(str(entry.version) ?? '');
      if (v) res.pkgs.push(mk('PyPI', name, v[1], file, { direct: true }));
      else res.unresolved.push({ name, spec: str(entry.version) ?? '(git or path)', file });
    }
  }
  return res;
}

/** Cargo.lock, poetry.lock and uv.lock share the `[[package]]` shape. */
export function parseTomlLock(text: string, file: string, ecosystem: Ecosystem): ParseResult {
  const res = EMPTY();
  const blocks = text.split(/^\[\[package\]\]\s*$/m).slice(1);
  let offset = text.split(/^\[\[package\]\]\s*$/m)[0].split(/\r?\n/).length;
  for (const block of blocks) {
    const name = /^name\s*=\s*"([^"]+)"/m.exec(block)?.[1];
    const version = /^version\s*=\s*"([^"]+)"/m.exec(block)?.[1];
    const source = /^source\s*=\s*(.+)$/m.exec(block)?.[1] ?? '';
    // A package with no registry source is the project itself or a path crate.
    const local = ecosystem === 'crates.io' ? !source : /editable|virtual|directory/.test(source);
    if (name && version && !local) res.pkgs.push(mk(ecosystem, name, version, file, { line: offset }));
    offset += block.split(/\r?\n/).length;
  }
  return res;
}

export function parseGoMod(text: string, file: string): ParseResult {
  const res = EMPTY();
  let inBlock = false;
  text.split(/\r?\n/).forEach((raw, i) => {
    const line = raw.trim();
    if (/^require\s*\($/.test(line)) { inBlock = true; return; }
    if (inBlock && line === ')') { inBlock = false; return; }
    const body = inBlock ? line : /^require\s+(.+)$/.exec(line)?.[1];
    if (!body) return;
    const m = /^(\S+)\s+(v\S+?)(\s*\/\/\s*indirect)?$/.exec(body.trim());
    if (m) res.pkgs.push(mk('Go', m[1], m[2], file, { line: i + 1, direct: !m[3] }));
  });
  return res;
}

export function parseGemfileLock(text: string, file: string): ParseResult {
  const res = EMPTY();
  let inSpecs = false;
  text.split(/\r?\n/).forEach((raw, i) => {
    if (/^\S/.test(raw)) inSpecs = false;
    if (/^\s{2}specs:\s*$/.test(raw)) { inSpecs = true; return; }
    const m = inSpecs ? /^ {4}([^\s(]+) \(([^)]+)\)\s*$/.exec(raw) : null;
    if (m) res.pkgs.push(mk('RubyGems', m[1], m[2].split('-')[0], file, { line: i + 1 }));
  });
  return res;
}

export function parseComposerLock(text: string, file: string): ParseResult {
  const res = EMPTY();
  const json = parseJson(text);
  if (!json) return res;
  for (const section of ['packages', 'packages-dev']) {
    const list = json[section];
    if (!Array.isArray(list)) continue;
    for (const raw of list) {
      if (!raw || typeof raw !== 'object') continue;
      const entry = raw as Record<string, unknown>;
      const name = str(entry.name);
      const version = str(entry.version);
      const licence = Array.isArray(entry.license) ? entry.license.filter((x): x is string => typeof x === 'string').join(' OR ') : undefined;
      if (name && version) res.pkgs.push(mk('Packagist', name, version.replace(/^v(?=\d)/, ''), file, { licence: licence || undefined }));
    }
  }
  return res;
}

export function parseNuGetLock(text: string, file: string): ParseResult {
  const res = EMPTY();
  const json = parseJson(text);
  if (!json) return res;
  const seen = new Set<string>();
  const deps = json.dependencies;
  if (!deps || typeof deps !== 'object' || Array.isArray(deps)) return res;
  for (const framework of Object.values(deps as Record<string, unknown>)) {
    if (!framework || typeof framework !== 'object' || Array.isArray(framework)) continue;
    for (const [name, raw] of Object.entries(framework as Record<string, unknown>)) {
      if (!raw || typeof raw !== 'object') continue;
      const entry = raw as Record<string, unknown>;
      const version = str(entry.resolved);
      if (!version || seen.has(`${name}@${version}`)) continue;
      seen.add(`${name}@${version}`);
      res.pkgs.push(mk('NuGet', name, version, file, { direct: entry.type === 'Direct' }));
    }
  }
  return res;
}

export function parsePom(text: string, file: string): ParseResult {
  const res = EMPTY();
  const props = new Map<string, string>();
  for (const m of text.matchAll(/<properties>([\s\S]*?)<\/properties>/g)) {
    for (const p of m[1].matchAll(/<([\w.-]+)>([^<]+)<\/\1>/g)) props.set(p[1], p[2].trim());
  }
  let body = text.replace(/<dependencyManagement>[\s\S]*?<\/dependencyManagement>/g, '');
  let prev: string;
  do {
    prev = body;
    body = body.replace(/<!--[\s\S]*?-->/g, '');
  } while (body !== prev);
  for (const m of body.matchAll(/<dependency>([\s\S]*?)<\/dependency>/g)) {
    const tag = (t: string): string | undefined => new RegExp(`<${t}>\\s*([^<]+?)\\s*</${t}>`).exec(m[1])?.[1];
    const group = tag('groupId');
    const artifact = tag('artifactId');
    const raw = tag('version');
    if (!group || !artifact) continue;
    const version = raw?.replace(/\$\{([^}]+)\}/g, (_, k: string) => props.get(k) ?? '${' + k + '}');
    if (!version || version.includes('${')) res.unresolved.push({ name: `${group}:${artifact}`, spec: raw ?? '(managed by a parent or BOM)', file });
    else res.pkgs.push(mk('Maven', `${group}:${artifact}`, version, file, { direct: true }));
  }
  return res;
}

/** `uses: owner/repo@ref` in a workflow. A ref that is not a version or a SHA is reported as unresolved. */
export function parseWorkflowUses(text: string, file: string): ParseResult {
  const res = EMPTY();
  text.split(/\r?\n/).forEach((raw, i) => {
    const m = /^\s*-?\s*uses:\s*['"]?([\w.-]+\/[\w./-]+)@([\w.-]+)['"]?/.exec(raw);
    if (!m || m[1].startsWith('./')) return;
    const name = m[1].split('/').slice(0, 2).join('/');
    if (/^v?\d/.test(m[2]) || /^[0-9a-f]{40}$/.test(m[2])) res.pkgs.push(mk('GitHub Actions', name, m[2], file, { line: i + 1, direct: true }));
    else res.unresolved.push({ name, spec: `@${m[2]}`, file, line: i + 1 });
  });
  return res;
}

/** Parse one file by its path. Unknown names return an empty result. */
export function parseDependencyFile(rel: string, text: string): ParseResult {
  const hit = SUPPORTED_FILES.find((s) => s.pattern.test(rel));
  if (!hit) return EMPTY();
  switch (hit.kind) {
    case 'package-lock.json': return parsePackageLock(text, rel);
    case 'yarn.lock': return parseYarnLock(text, rel);
    case 'pnpm-lock.yaml': return parsePnpmLock(text, rel);
    case 'requirements.txt': return parseRequirements(text, rel);
    case 'Pipfile.lock': return parsePipfileLock(text, rel);
    case 'toml-lock': return parseTomlLock(text, rel, hit.ecosystem);
    case 'go.mod': return parseGoMod(text, rel);
    case 'Gemfile.lock': return parseGemfileLock(text, rel);
    case 'composer.lock': return parseComposerLock(text, rel);
    case 'packages.lock.json': return parseNuGetLock(text, rel);
    case 'pom.xml': return parsePom(text, rel);
    default: return parseWorkflowUses(text, rel);
  }
}

export function dedupe(pkgs: Pkg[]): Pkg[] {
  const seen = new Set<string>();
  return pkgs.filter((p) => {
    const key = `${p.purl}|${p.file}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function baseName(rel: string): string {
  return path.posix.basename(rel);
}
