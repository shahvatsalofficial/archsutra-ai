// One-shot: write a hash-pinned requirements file for the Ubuntu comparison job.
// Run: node scripts/pin-semgrep.mjs
import { writeFileSync } from 'node:fs';

const ROOT = 'semgrep';
const ROOT_VERSION = '1.183.0';

const parseSpec = (spec) => {
  const parts = [];
  const re = /(==|~=|>=|<=|!=|<|>)\s*([^\s,]+)/g;
  let m;
  while ((m = re.exec(spec))) parts.push([m[1], m[2]]);
  return parts;
};

const cmp = (a, b) => {
  const as = a.split(/\.|b/).map((x) => x);
  const bs = b.split(/\.|b/).map((x) => x);
  const n = Math.max(as.length, bs.length);
  for (let i = 0; i < n; i++) {
    const av = as[i] ?? '0';
    const bv = bs[i] ?? '0';
    const an = Number(av);
    const bn = Number(bv);
    if (Number.isFinite(an) && Number.isFinite(bn) && an !== bn) return an - bn;
    if (av !== bv) return av < bv ? -1 : 1;
  }
  return 0;
};

const satisfies = (version, spec) => parseSpec(spec).every(([op, want]) => {
  const c = cmp(version, want);
  if (op === '==') {
    if (want.includes('*')) {
      const prefix = want.replace(/\.\*$/, '').replace(/\*$/, '');
      return version === prefix || version.startsWith(prefix + '.');
    }
    return c === 0;
  }
  if (op === '>=') return c >= 0;
  if (op === '<=') return c <= 0;
  if (op === '>') return c > 0;
  if (op === '<') return c < 0;
  if (op === '!=') return c !== 0;
  if (op === '~=') {
    if (c < 0) return false;
    const prefix = want.split('.').slice(0, -1).join('.');
    return version === want || version.startsWith(prefix + '.');
  }
  return false;
});

const markerOk = (marker) => {
  if (!marker) return true;
  if (/extra\s*==/.test(marker)) return false;
  if (/sys_platform\s*==\s*'win32'|sys_platform\s*==\s*"win32"|os_name\s*==\s*'nt'/.test(marker) && !/sys_platform\s*!=/.test(marker)) return false;
  return true;
};

const wheelScore = (filename) => {
  if (filename.includes('manylinux') && filename.includes('x86_64')) return 3;
  if (filename.includes('py3-none-any') || filename.includes('py2.py3-none-any')) return 2;
  return 0;
};

const pickWheel = (urls) => urls
  .filter((u) => u.packagetype === 'bdist_wheel' && wheelScore(u.filename) > 0)
  .sort((a, b) => wheelScore(b.filename) - wheelScore(a.filename))[0];

const info = async (name, version) => {
  const url = version
    ? `https://pypi.org/pypi/${name}/${version}/json`
    : `https://pypi.org/pypi/${name}/json`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${name}@${version ?? 'latest'} ${res.status}`);
  return res.json();
};

const chosen = new Map();

async function add(name, spec) {
  const key = name.toLowerCase().replace(/_/g, '-');
  if (chosen.has(key)) return;
  const meta = await info(name);
  const versions = Object.keys(meta.releases).filter((v) => !meta.releases[v].some((f) => f.yanked) && satisfies(v, spec || '>=0'));
  versions.sort(cmp);
  const version = versions.at(-1);
  if (!version) throw new Error(`no version of ${name} matches ${spec}`);
  const rel = await info(name, version);
  const wheel = pickWheel(rel.urls);
  if (!wheel) throw new Error(`no linux wheel for ${name}==${version}`);
  chosen.set(key, { name, version, hash: wheel.digests.sha256 });
  for (const raw of rel.info.requires_dist ?? []) {
    const [head, marker] = raw.split(';').map((s) => s.trim());
    if (!markerOk(marker)) continue;
    const dep = head.match(/^([A-Za-z0-9_.-]+)\s*(.*)$/);
    if (!dep) continue;
    await add(dep[1], dep[2] || '>=0');
  }
}

await add(ROOT, `==${ROOT_VERSION}`);
const lines = [...chosen.values()]
  .sort((a, b) => a.name.localeCompare(b.name))
  .map((p) => `${p.name}==${p.version} \\\n    --hash=sha256:${p.hash}`);
const body = `# Hash pins for the Ubuntu comparison job. Generated for semgrep==${ROOT_VERSION}.\n${lines.join('\n')}\n`;
writeFileSync(new URL('../.github/semgrep-requirements.txt', import.meta.url), body);
console.log(`wrote ${chosen.size} packages`);
