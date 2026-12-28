/** Longest known module path that is a suffix of an import. Stdlib names only match when a repo module is actually named that. */
export function moduleForImport(spec: string, moduleNames: Set<string>): string | undefined {
  const norm = spec.replace(/::/g, '/').replace(/\./g, '/').replace(/^\/+|\/+$/g, '');
  const parts = norm.split('/').filter((p) => p && p !== 'crate' && p !== 'super' && p !== 'self');
  let best: string | undefined;
  for (let i = 0; i < parts.length; i++) {
    const suffix = parts.slice(i).join('/');
    for (const cand of [suffix, `src/${suffix}`]) {
      if (moduleNames.has(cand) && (best === undefined || cand.length > best.length)) best = cand;
    }
  }
  // `use crate::beta::Item` ends in an item, not a module: try again without the last segment.
  if (best === undefined && /^crate::\w+::/.test(spec)) return moduleForImport(spec.replace(/::\w*$/, ''), moduleNames);
  return best;
}

const GO_IMPORT = /"([^"]+)"/g;
const DOT_IMPORT = /^\s*import\s+(?:static\s+)?([A-Za-z_][\w.]*)/;
const CS_USING = /^\s*using\s+(?:static\s+)?([A-Za-z_][\w.]*)\s*;/;
const RUST_USE = /^\s*(?:pub\s+)?use\s+([A-Za-z_][\w:]*)/;
const RUST_MOD = /^\s*(?:pub\s+)?mod\s+([A-Za-z_][\w]*)\s*;/;

export function importSpecs(ext: string, line: string, fromRel: string): string[] {
  if (ext === '.go') return [...line.matchAll(GO_IMPORT)].map((m) => m[1]).filter((s) => s.includes('/'));
  if (ext === '.java' || ext === '.kt') {
    const m = DOT_IMPORT.exec(line);
    if (!m) return [];
    // Packages are lowercase; the first class-like segment is a class, so the package is what comes before it.
    // Class-like means a capital followed by a lowercase letter, or a single capital (`B`). All-caps segments
    // such as `ACME` are treated as package names, not classes.
    // `import com.x.beta.B;` and `import static com.x.beta.Util.run;` both point at package `com.x.beta`.
    const parts = m[1].split('.');
    const cls = parts.findIndex((p, i) => i > 0 && /^[A-Z](?:$|\w*[a-z])/.test(p));
    return [cls > 0 ? parts.slice(0, cls).join('.') : m[1]];
  }
  if (ext === '.cs') {
    const m = CS_USING.exec(line);
    return m ? [m[1]] : [];
  }
  if (ext === '.rs') {
    const use = RUST_USE.exec(line);
    if (use) return [use[1]];
    const mod = RUST_MOD.exec(line);
    if (!mod) return [];
    const dir = fromRel.split('/').slice(0, -1).join('/');
    return [dir ? `${dir}/${mod[1]}` : mod[1]];
  }
  if (ext === '.php') {
    const req = line.match(/\b(?:require|require_once|include|include_once)\s*\(?\s*['"]([^'"]+)['"]/);
    if (req) return [req[1]];
    const use = line.match(/\buse\s+([A-Za-z_\\][\w\\]*)/);
    if (use) return [use[1].replace(/\\/g, '/')];
    return [];
  }
  if (ext === '.rb') {
    const rel = line.match(/\brequire_relative\s+['"]([^'"]+)['"]/);
    if (rel) return [`./${rel[1]}`];
    const req = line.match(/\brequire\s+['"]([^'"]+)['"]/);
    if (req) return [req[1]];
    return [];
  }
  if (ext === '.swift') {
    const m = line.match(/^\s*import\s+([A-Za-z_][\w]*)/);
    return m ? [m[1]] : [];
  }
  if (ext === '.dart') {
    const m = line.match(/\bimport\s+['"]([^'"]+)['"]/);
    return m ? [m[1]] : [];
  }
  return [];
}

/** Rewrite a bare specifier with the longest matching config alias. `*` is one path suffix. */
export function applyAlias(spec: string, aliases: Record<string, string>): string | undefined {
  const entries = Object.entries(aliases).sort((a, b) => b[0].length - a[0].length);
  for (const [from, to] of entries) {
    if (from.length > 80 || to.length > 160 || from.includes('..') || to.includes('..')) continue;
    if (from.endsWith('/*') && spec.startsWith(from.slice(0, -1))) return `${to.replace(/\*$/, '')}${spec.slice(from.length - 1)}`;
    if (spec === from) return to;
  }
  return undefined;
}
