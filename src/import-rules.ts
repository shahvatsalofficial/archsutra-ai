// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah

import { lstat, mkdir, open, readFile, readdir, rename, writeFile } from 'node:fs/promises';
import { constants } from 'node:fs';
import path from 'node:path';
import { type ArchConfig, type Boundary, type LayerDef, loadConfig, parseConfig } from './config.js';
import { UsageError } from './write.js';

export interface ImportNote {
  source: 'dependency-cruiser' | 'import-linter' | 'archunit';
  name: string;
  status: 'converted' | 'unsupported';
  reason: string;
}

export interface ImportPatch {
  boundaries: Boundary[];
  layers: LayerDef[];
  maxCycles?: number;
  notes: ImportNote[];
}

const LIMIT = 40;
const FILE_CAP = 200_000;

function converted(source: ImportNote['source'], name: string, reason: string): ImportNote {
  return { source, name, status: 'converted', reason };
}

function unsupported(source: ImportNote['source'], name: string, reason: string): ImportNote {
  return { source, name, status: 'unsupported', reason };
}

/** A dependency-cruiser path regex that is only a folder prefix. */
export function prefixFromRegex(pattern: string): string | undefined {
  const match = /^\^?([A-Za-z0-9_./-]{1,80})\$?$/.exec(pattern);
  if (!match) return undefined;
  const value = match[1].replace(/\/+$/, '');
  if (!value || value.includes('..') || value.length > 80) return undefined;
  return value;
}

function moduleToPath(name: string): string | undefined {
  if (!/^[A-Za-z_][\w]*(\.[A-Za-z_][\w]*)*$/.test(name) || name.length > 80) return undefined;
  return name.replace(/\./g, '/');
}

function packageToPath(pkg: string): string | undefined {
  if (pkg.includes('*') || pkg.includes('(') || pkg.includes('|')) return undefined;
  const value = pkg.replace(/^\.+/, '').replace(/\.+$/, '').replace(/\./g, '/');
  if (!/^[A-Za-z0-9_/-]{1,80}$/.test(value) || value.includes('..')) return undefined;
  return value;
}

function pushBoundary(patch: ImportPatch, source: ImportNote['source'], name: string, from: string, to: string, reason: string): void {
  if (patch.boundaries.length >= LIMIT) {
    patch.notes.push(unsupported(source, name, 'The boundary list already has 40 entries.'));
    return;
  }
  if (patch.boundaries.some((row) => row.from === from && row.to === to && row.allow === false)) {
    patch.notes.push(unsupported(source, name, `The same forbidden boundary ${from} -> ${to} is already copied.`));
    return;
  }
  patch.boundaries.push({ from, to, allow: false });
  patch.notes.push(converted(source, name, reason));
}

function isObj(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function cruiserRule(patch: ImportPatch, raw: unknown, index: number): void {
  const name = isObj(raw) && typeof raw.name === 'string' && raw.name.length > 0 && raw.name.length <= 80 ? raw.name : `rule-${index + 1}`;
  if (!isObj(raw)) {
    patch.notes.push(unsupported('dependency-cruiser', name, 'The rule is not an object.'));
    return;
  }
  const from = isObj(raw.from) ? raw.from : {};
  const to = isObj(raw.to) ? raw.to : {};
  if (to.circular === true && from.path === undefined && to.path === undefined) {
    if (patch.maxCycles === undefined) patch.maxCycles = 0;
    patch.notes.push(converted('dependency-cruiser', name, 'Circular rule maps to a cycle budget of 0. ArchSutra counts module cycles, not file cycles. The original severity is not kept.'));
    return;
  }
  if (typeof from.path === 'string' && typeof to.path === 'string' && from.pathNot === undefined && to.pathNot === undefined && to.dependencyTypes === undefined) {
    const fromPath = prefixFromRegex(from.path);
    const toPath = prefixFromRegex(to.path);
    if (!fromPath || !toPath) {
      patch.notes.push(unsupported('dependency-cruiser', name, 'The path is a regular expression, not a plain folder prefix. ArchSutra stores folder prefixes only.'));
      return;
    }
    const severity = typeof raw.severity === 'string' ? raw.severity : 'unset';
    pushBoundary(patch, 'dependency-cruiser', name, fromPath, toPath, `Forbidden boundary ${fromPath} -> ${toPath}. ArchSutra reports it as AS-FIT-001 (medium). The original severity was ${severity}.`);
    return;
  }
  const fields = Object.keys(to).concat(Object.keys(from).map((key) => `from.${key}`));
  patch.notes.push(unsupported('dependency-cruiser', name, `This rule uses ${fields.join(', ') || 'no path'}. Only a plain from.path plus to.path, or to.circular, is copied.`));
}

class LiteralParser {
  private i = 0;

  constructor(private readonly s: string) {}

  parse(): unknown {
    const value = this.value();
    this.skip();
    if (this.i !== this.s.length) throw new Error('trailing');
    return value;
  }

  private skip(): void {
    while (this.i < this.s.length && /\s/.test(this.s[this.i] ?? '')) this.i += 1;
  }

  private value(): unknown {
    this.skip();
    const c = this.s[this.i];
    if (c === '{') return this.object();
    if (c === '[') return this.array();
    if (c === '"' || c === "'") return this.string(c);
    if (c === '-' || (c !== undefined && c >= '0' && c <= '9')) return this.number();
    const word = this.word();
    if (word === 'true') return true;
    if (word === 'false') return false;
    if (word === 'null') return null;
    throw new Error('not a literal');
  }

  private object(): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    this.i += 1;
    this.skip();
    if (this.s[this.i] === '}') {
      this.i += 1;
      return out;
    }
    while (this.i < this.s.length) {
      this.skip();
      const key = this.s[this.i] === '"' || this.s[this.i] === "'" ? this.string(this.s[this.i] ?? '"') : this.word();
      this.skip();
      if (this.s[this.i] !== ':') throw new Error('key');
      this.i += 1;
      out[key] = this.value();
      this.skip();
      if (this.s[this.i] === ',') {
        this.i += 1;
        this.skip();
        if (this.s[this.i] === '}') {
          this.i += 1;
          return out;
        }
        continue;
      }
      if (this.s[this.i] === '}') {
        this.i += 1;
        return out;
      }
      throw new Error('object');
    }
    throw new Error('object');
  }

  private array(): unknown[] {
    const out: unknown[] = [];
    this.i += 1;
    this.skip();
    if (this.s[this.i] === ']') {
      this.i += 1;
      return out;
    }
    while (this.i < this.s.length) {
      out.push(this.value());
      this.skip();
      if (this.s[this.i] === ',') {
        this.i += 1;
        this.skip();
        if (this.s[this.i] === ']') {
          this.i += 1;
          return out;
        }
        continue;
      }
      if (this.s[this.i] === ']') {
        this.i += 1;
        return out;
      }
      throw new Error('array');
    }
    throw new Error('array');
  }

  private string(quote: string): string {
    this.i += 1;
    let out = '';
    while (this.i < this.s.length) {
      const c = this.s[this.i];
      if (c === '\\') {
        const n = this.s[this.i + 1];
        if (n === undefined) throw new Error('escape');
        out += n === 'n' ? '\n' : n === 't' ? '\t' : n;
        this.i += 2;
        continue;
      }
      if (c === quote) {
        this.i += 1;
        return out;
      }
      out += c;
      this.i += 1;
    }
    throw new Error('string');
  }

  private number(): number {
    const start = this.i;
    if (this.s[this.i] === '-') this.i += 1;
    while (this.i < this.s.length && /[0-9.]/.test(this.s[this.i] ?? '')) this.i += 1;
    const value = Number(this.s.slice(start, this.i));
    if (!Number.isFinite(value)) throw new Error('number');
    return value;
  }

  private word(): string {
    const start = this.i;
    while (this.i < this.s.length && /[A-Za-z0-9_$]/.test(this.s[this.i] ?? '')) this.i += 1;
    if (this.i === start) throw new Error('word');
    return this.s.slice(start, this.i);
  }
}

function stripComments(src: string): string {
  let out = '';
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === '"' || c === "'") {
      const start = i;
      i += 1;
      while (i < src.length) {
        if (src[i] === '\\') {
          i += 2;
          continue;
        }
        if (src[i] === c) {
          i += 1;
          break;
        }
        i += 1;
      }
      out += src.slice(start, i);
      continue;
    }
    if (c === '/' && src[i + 1] === '/') {
      i += 2;
      while (i < src.length && src[i] !== '\n') i += 1;
      continue;
    }
    if (c === '/' && src[i + 1] === '*') {
      i += 2;
      while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) i += 1;
      i += 2;
      out += ' ';
      continue;
    }
    out += c;
    i += 1;
  }
  return out;
}

interface Slice {
  text: string;
  callable: boolean;
}

function readValue(src: string, start: number): { end: number; slice: Slice } {
  let i = start;
  while (i < src.length && /\s/.test(src[i] ?? '')) i += 1;
  const from = i;
  const c = src[i];
  if (c !== '{' && c !== '[') {
    if (c === '"' || c === "'") {
      i += 1;
      while (i < src.length) {
        if (src[i] === '\\') {
          i += 2;
          continue;
        }
        if (src[i] === c) return { end: i + 1, slice: { text: src.slice(from, i + 1), callable: false } };
        i += 1;
      }
      throw new Error('string');
    }
    while (i < src.length && !/[\s,\]}]/.test(src[i] ?? '')) i += 1;
    return { end: i, slice: { text: src.slice(from, i), callable: src.slice(from, i).includes('(') } };
  }
  const open = c;
  const close = c === '{' ? '}' : ']';
  let depth = 0;
  let callable = false;
  while (i < src.length) {
    const ch = src[i];
    if (ch === '"' || ch === "'") {
      const quote = ch;
      i += 1;
      while (i < src.length) {
        if (src[i] === '\\') {
          i += 2;
          continue;
        }
        if (src[i] === quote) break;
        i += 1;
      }
      i += 1;
      continue;
    }
    if (ch === '(') callable = true;
    if (ch === open) depth += 1;
    if (ch === close) {
      depth -= 1;
      if (depth === 0) return { end: i + 1, slice: { text: src.slice(from, i + 1), callable } };
    }
    i += 1;
  }
  throw new Error('value');
}

function findKey(src: string, key: string): number {
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === '"' || c === "'") {
      const quote = c;
      i += 1;
      while (i < src.length) {
        if (src[i] === '\\') {
          i += 2;
          continue;
        }
        if (src[i] === quote) break;
        i += 1;
      }
      i += 1;
      continue;
    }
    if (src.startsWith(key, i) && !/[A-Za-z0-9_]/.test(src[i - 1] ?? '') && !/[A-Za-z0-9_]/.test(src[i + key.length] ?? '')) return i + key.length;
    i += 1;
  }
  return -1;
}

/** Read a dependency-cruiser file as text. The file is never executed. */
export function cruiserPatch(text: string, asJson: boolean): ImportPatch {
  const patch: ImportPatch = { boundaries: [], layers: [], notes: [] };
  if (text.length > FILE_CAP) {
    patch.notes.push(unsupported('dependency-cruiser', 'file', 'The file is larger than 200000 bytes.'));
    return patch;
  }
  let rules: unknown[] = [];
  try {
    if (asJson) {
      const parsed = JSON.parse(text) as unknown;
      if (!isObj(parsed) || !Array.isArray(parsed.forbidden)) {
        patch.notes.push(unsupported('dependency-cruiser', 'file', 'JSON must contain a forbidden array.'));
        return patch;
      }
      rules = parsed.forbidden;
    } else {
      const src = stripComments(text);
      const at = findKey(src, 'forbidden');
      if (at < 0) {
        patch.notes.push(unsupported('dependency-cruiser', 'file', 'No forbidden array was found. The file was not executed.'));
        return patch;
      }
      let i = at;
      while (i < src.length && src[i] !== '[') i += 1;
      if (src[i] !== '[') {
        patch.notes.push(unsupported('dependency-cruiser', 'file', 'forbidden is not an array. The file was not executed.'));
        return patch;
      }
      i += 1;
      while (i < src.length) {
        while (i < src.length && /[\s,]/.test(src[i] ?? '')) i += 1;
        if (src[i] === ']') break;
        const read = readValue(src, i);
        i = read.end;
        if (read.slice.callable) {
          patch.notes.push(unsupported('dependency-cruiser', `rule-${rules.length + 1}`, 'The rule calls a function. ArchSutra does not execute JavaScript.'));
          rules.push(null);
          continue;
        }
        rules.push(new LiteralParser(read.slice.text).parse());
        if (rules.length > LIMIT) break;
      }
    }
  } catch {
    patch.notes.push(unsupported('dependency-cruiser', 'file', 'The file could not be read as literal data. It was not executed.'));
    return patch;
  }
  const list = rules.slice(0, LIMIT);
  if (rules.length > LIMIT) patch.notes.push(unsupported('dependency-cruiser', 'file', 'Only the first 40 forbidden rules were read.'));
  list.forEach((rule, index) => {
    if (rule !== null) cruiserRule(patch, rule, index);
  });
  return patch;
}

interface Contract {
  name: string;
  type: string;
  fields: Record<string, string[]>;
}

function continuation(lines: string[]): { name: string; type: string; fields: Record<string, string[]> }[] {
  const sections: { name: string; type: string; fields: Record<string, string[]> }[] = [];
  let current: { name: string; fields: Record<string, string[]>; last?: string } | undefined;
  for (const line of lines) {
    const section = /^\[importlinter:contract:(.+)]$/.exec(line.trim());
    if (section) {
      current = { name: section[1] ?? 'contract', fields: {} };
      sections.push({ name: current.name, type: '', fields: current.fields });
      continue;
    }
    if (!current || line.trim().startsWith('[importlinter]')) {
      current = undefined;
      continue;
    }
    if (/^\s+\S/.test(line) && current.last) {
      current.fields[current.last]?.push(line.trim());
      continue;
    }
    const row = /^([A-Za-z0-9_]+)\s*=\s*(.*)$/.exec(line.trim());
    if (!row || !current) continue;
    const key = row[1] ?? '';
    const value = (row[2] ?? '').trim();
    current.fields[key] = value ? [value] : [];
    current.last = key;
    if (key === 'type') sections[sections.length - 1]!.type = value;
    if (key === 'name' && value) sections[sections.length - 1]!.name = value;
  }
  return sections;
}

function applyContract(patch: ImportPatch, contract: Contract): void {
  const name = contract.name.slice(0, 80) || 'contract';
  if (contract.type === 'forbidden') {
    const sources = contract.fields.source_modules ?? [];
    const banned = contract.fields.forbidden_modules ?? [];
    if (!sources.length || !banned.length) {
      patch.notes.push(unsupported('import-linter', name, 'A forbidden contract needs source_modules and forbidden_modules.'));
      return;
    }
    for (const source of sources) {
      for (const target of banned) {
        const from = moduleToPath(source);
        const to = moduleToPath(target);
        if (!from || !to) {
          patch.notes.push(unsupported('import-linter', name, `Module name ${source} or ${target} is not a plain dotted name.`));
          continue;
        }
        pushBoundary(patch, 'import-linter', name, from, to, `Forbidden modules become the folder boundary ${from} -> ${to}. Dots in the module name become slashes.`);
      }
    }
    return;
  }
  if (contract.type === 'independence') {
    const modules = (contract.fields.modules ?? []).map(moduleToPath);
    if (modules.some((item) => !item)) {
      patch.notes.push(unsupported('import-linter', name, 'An independence module name is not a plain dotted name.'));
      return;
    }
    const names = modules as string[];
    for (const from of names) {
      for (const to of names) {
        if (from !== to) pushBoundary(patch, 'import-linter', name, from, to, `Independence means ${from} must not import ${to}.`);
      }
    }
    return;
  }
  if (contract.type === 'layers') {
    const layers = contract.fields.layers ?? [];
    const paths = layers.map(moduleToPath);
    if (!paths.length || paths.some((item) => !item)) {
      patch.notes.push(unsupported('import-linter', name, 'A layers contract needs plain dotted module names.'));
      return;
    }
    const names = paths as string[];
    if (patch.layers.length) {
      patch.notes.push(unsupported('import-linter', name, 'A layer list was already copied from another contract.'));
      return;
    }
    patch.layers.push(...names.map((item) => ({ name: item.split('/').at(-1) ?? item, pattern: item })));
    for (let lower = 1; lower < names.length; lower += 1) {
      for (let higher = 0; higher < lower; higher += 1) {
        pushBoundary(patch, 'import-linter', name, names[lower] ?? '', names[higher] ?? '', 'A lower layer must not import a higher layer. import-linter lists the highest layer first.');
      }
    }
    return;
  }
  patch.notes.push(unsupported('import-linter', name, `Contract type ${contract.type || 'missing'} is not copied. Copied types are forbidden, independence, and layers.`));
}

export function linterPatch(text: string): ImportPatch {
  const patch: ImportPatch = { boundaries: [], layers: [], notes: [] };
  if (text.length > FILE_CAP) {
    patch.notes.push(unsupported('import-linter', 'file', 'The file is larger than 200000 bytes.'));
    return patch;
  }
  const contracts = continuation(text.split(/\r?\n/)).map((row) => ({ name: row.name, type: row.type, fields: row.fields }));
  if (!contracts.length) {
    patch.notes.push(unsupported('import-linter', 'file', 'No [importlinter:contract:*] section was found.'));
    return patch;
  }
  for (const contract of contracts.slice(0, LIMIT)) applyContract(patch, contract);
  if (contracts.length > LIMIT) patch.notes.push(unsupported('import-linter', 'file', 'Only the first 40 contracts were read.'));
  return patch;
}

export function archunitPatch(text: string, name: string): ImportPatch {
  const patch: ImportPatch = { boundaries: [], layers: [], notes: [] };
  if (text.length > FILE_CAP) {
    patch.notes.push(unsupported('archunit', name, 'The file is larger than 200000 bytes.'));
    return patch;
  }
  if (text.includes('onlyDependOn')) {
    patch.notes.push(unsupported('archunit', name, 'onlyDependOn needs an allow-list. ArchSutra stores forbidden boundaries, so this rule was not copied.'));
  }
  const seen = new Set<string>();
  const archForbidden = /noClasses\(\)[\s\S]{0,300}?resideInAPackage\(\s*"([^"]{1,120})"\s*\)[\s\S]{0,300}?dependOnClassesThat\(\)[\s\S]{0,120}?resideInAPackage\(\s*"([^"]{1,120})"\s*\)/g;
  for (const match of text.matchAll(archForbidden)) {
    const from = packageToPath(match[1] ?? '');
    const to = packageToPath(match[2] ?? '');
    const label = `${match[1] ?? ''} -> ${match[2] ?? ''}`;
    if (!from || !to) {
      patch.notes.push(unsupported('archunit', name, `Package ${label} is not a plain package name.`));
      continue;
    }
    const key = `${from}->${to}`;
    if (seen.has(key)) continue;
    seen.add(key);
    pushBoundary(patch, 'archunit', name, from, to, `noClasses in ${from} must not depend on ${to}. The Java file was not compiled or run.`);
  }
  for (const line of text.split(/\r?\n/)) {
    const row = /^forbidden\s+([A-Za-z0-9_./-]+)\s+([A-Za-z0-9_./-]+)\s*$/.exec(line.trim());
    if (!row) continue;
    const from = packageToPath(row[1] ?? '');
    const to = packageToPath(row[2] ?? '');
    if (!from || !to) {
      patch.notes.push(unsupported('archunit', name, `Line "${line.trim().slice(0, 80)}" is not a plain forbidden pair.`));
      continue;
    }
    pushBoundary(patch, 'archunit', name, from, to, `Plain rule: ${from} must not import ${to}.`);
  }
  if (!patch.notes.length) patch.notes.push(unsupported('archunit', name, 'No noClasses().dependOnClassesThat() rule or "forbidden <from> <to>" line was found. The file was not executed.'));
  return patch;
}

export function mergePatch(base: ArchConfig, parts: ImportPatch[]): { config: ArchConfig; notes: ImportNote[] } {
  const notes: ImportNote[] = [];
  const boundaries = [...base.boundaries];
  let layers = [...base.layers];
  const fitness = [...base.fitness];
  const cycleTaken = fitness.some((row) => row.maxCycles !== undefined);
  let omitted = 0;
  let layerConflict = false;
  for (const part of parts) {
    for (const note of part.notes) {
      if (note.status === 'converted' && note.reason.startsWith('Circular rule') && cycleTaken) {
        notes.push(unsupported(note.source, note.name, 'A cycle budget is already set. It was not overwritten.'));
      } else notes.push(note);
    }
    for (const boundary of part.boundaries) {
      if (boundaries.some((row) => row.from === boundary.from && row.to === boundary.to && row.allow === boundary.allow)) continue;
      if (boundaries.length >= LIMIT) {
        omitted += 1;
        continue;
      }
      boundaries.push(boundary);
    }
    if (part.layers.length) {
      if (!layers.length) layers = part.layers.slice(0, 20).map((layer) => ({ name: layer.name.slice(0, 40), pattern: layer.pattern }));
      else layerConflict = true;
    }
    if (part.maxCycles === 0 && !cycleTaken && !fitness.some((row) => row.id === 'imported-cycles')) {
      fitness.push({ id: 'imported-cycles', maxCycles: 0 });
    }
  }
  if (layerConflict) notes.push(unsupported('import-linter', 'layers', 'Layers are already set in .archsutra/config.json. They were not overwritten.'));
  if (omitted > 0) notes.push(unsupported('dependency-cruiser', 'boundaries', `${omitted} boundaries did not fit in the list of 40.`));
  return { config: parseConfig({ ...base, boundaries, layers, fitness }), notes };
}

export function formatReport(notes: ImportNote[], wrote: boolean): string {
  const ok = notes.filter((note) => note.status === 'converted');
  const bad = notes.filter((note) => note.status === 'unsupported');
  const lines = [
    `${ok.length} rule(s) copied. ${bad.length} rule(s) not copied.`,
    'No network call. JavaScript, Python, and Java files were read as text and not executed.',
    '',
    'Copied',
  ];
  lines.push(ok.length ? ok.map((note) => `- ${note.name} (${note.source}): ${note.reason}`).join('\n') : '- none');
  lines.push('', 'Not copied');
  lines.push(bad.length ? bad.map((note) => `- ${note.name} (${note.source}): ${note.reason}`).join('\n') : '- none');
  lines.push('', wrote ? 'Wrote .archsutra/config.json.' : 'Dry run. Nothing was written.');
  return `${lines.join('\n')}\n`;
}

async function readCapped(file: string): Promise<string> {
  const link = new UsageError(`AS-E003: ${path.basename(file)} is a symlink.`);
  // Open first, then check the open handle, so the file cannot be swapped in between.
  const handle = await open(file, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0)).catch((error: NodeJS.ErrnoException) => {
    throw error.code === 'ELOOP' ? link : error;
  });
  try {
    if ((await lstat(file)).isSymbolicLink()) throw link;
    if ((await handle.stat()).size > FILE_CAP) throw new UsageError(`AS-E003: ${path.basename(file)} is larger than 200000 bytes.`);
    return await handle.readFile('utf8');
  } finally {
    await handle.close();
  }
}

async function firstFile(root: string, names: string[]): Promise<string | undefined> {
  for (const name of names) {
    const file = path.join(root, name);
    const info = await lstat(file).catch(() => undefined);
    if (info && !info.isSymbolicLink() && info.isFile()) return file;
  }
  return undefined;
}

async function archFiles(root: string): Promise<string[]> {
  const found: string[] = [];
  const skip = new Set(['node_modules', '.git', 'dist', 'coverage', '.archsutra']);
  const walk = async (dir: string, depth: number): Promise<void> => {
    if (depth > 6 || found.length >= 30) return;
    const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
    for (const entry of entries) {
      if (found.length >= 30) return;
      if (entry.isSymbolicLink()) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!skip.has(entry.name)) await walk(full, depth + 1);
        continue;
      }
      if (entry.name === 'archunit-rules.txt' || entry.name.endsWith('ArchTest.java') || entry.name.endsWith('ArchitectureTest.java')) found.push(full);
    }
  };
  await walk(root, 0);
  return found;
}

function combine(parts: ImportPatch[]): ImportPatch {
  return {
    boundaries: parts.flatMap((part) => part.boundaries),
    layers: parts.flatMap((part) => part.layers),
    maxCycles: parts.some((part) => part.maxCycles === 0) ? 0 : undefined,
    notes: parts.flatMap((part) => part.notes),
  };
}

export async function runImportRules(target: string, dry: boolean): Promise<{ code: number; text: string; data: unknown }> {
  const cruiserJson = await firstFile(target, ['.dependency-cruiser.json']);
  const cruiserJs = cruiserJson ? undefined : await firstFile(target, ['.dependency-cruiser.cjs', '.dependency-cruiser.js']);
  const linter = await firstFile(target, ['.importlinter', 'setup.cfg']);
  const arch = await archFiles(target);
  if (!cruiserJson && !cruiserJs && !linter && !arch.length) {
    throw new UsageError('AS-E003: no .dependency-cruiser.json, .importlinter, setup.cfg, archunit-rules.txt, or ArchTest.java was found. Nothing was written.');
  }
  const parts: ImportPatch[] = [];
  if (cruiserJson) parts.push(cruiserPatch(await readCapped(cruiserJson), true));
  if (cruiserJs) parts.push(cruiserPatch(await readCapped(cruiserJs), false));
  if (linter) {
    const text = await readCapped(linter);
    parts.push(linter.endsWith('setup.cfg') && !text.includes('[importlinter:contract:')
      ? { boundaries: [], layers: [], notes: [unsupported('import-linter', 'setup.cfg', 'setup.cfg has no [importlinter:contract:*] section.')] }
      : linterPatch(text));
  }
  for (const file of arch) parts.push(archunitPatch(await readCapped(file), path.basename(file)));
  const loaded = await loadConfig(target);
  if (loaded.error) throw new UsageError(loaded.error);
  const merged = mergePatch(loaded.config, [combine(parts)]);
  const text = formatReport(merged.notes, !dry);
  if (!dry) {
    const destDir = path.join(target, '.archsutra');
    const dest = path.join(destDir, 'config.json');
    const existing = await lstat(dest).catch(() => undefined);
    if (existing?.isSymbolicLink()) throw new UsageError('AS-E003: .archsutra/config.json is a symlink.');
    await mkdir(destDir, { recursive: true });
    // Write beside it and rename: rename replaces a link, it never writes through one.
    const temp = `${dest}.${process.pid}.tmp`;
    await writeFile(temp, `${JSON.stringify(merged.config, null, 2)}\n`, { encoding: 'utf8', flag: 'wx' });
    await rename(temp, dest);
  }
  return { code: 0, text, data: { copied: merged.notes.filter((note) => note.status === 'converted').length, skipped: merged.notes.filter((note) => note.status === 'unsupported').length, wrote: !dry } };
}
