// Performance benchmark on synthetic repositories. Each size runs in a fresh child process so peak RSS is meaningful.
//   node scripts/bench.mjs --case N   -> times one case and keeps it, for machines with a short command limit
//   node scripts/bench.mjs            -> writes docs/proof/benchmarks.json, then the page from it
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir, cpus, platform, release, totalmem } from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = fileURLToPath(import.meta.url);
const ROOT = path.resolve(path.dirname(HERE), '..');

function makeRepo(files, linesPerFile) {
  const dir = mkdtempSync(path.join(tmpdir(), 'archsutra-bench-'));
  const modules = 50;
  for (let i = 0; i < files; i++) {
    const m = i % modules;
    const d = path.join(dir, 'src', `mod${m}`);
    mkdirSync(d, { recursive: true });
    const body = [];
    if (m > 0) body.push(`import { x${i} } from '../mod${m - 1}/f${i - 1 >= 0 ? i - modules >= 0 ? i - modules : 0 : 0}.js';`);
    for (let l = 0; l < linesPerFile; l++) body.push(`export const v${i}_${l} = (a: number) => a + ${l}; // filler line ${l}`);
    writeFileSync(path.join(d, `f${i}.ts`), body.join('\n'));
  }
  writeFileSync(path.join(dir, 'package.json'), '{"name":"bench","dependencies":{}}');
  return dir;
}

if (process.argv[2] === 'child') {
  const { runAudit } = await import(pathToFileURL(path.join(ROOT, 'dist', 'audit.js')).href);
  const dir = process.argv[3];
  const t0 = performance.now();
  const res = await runAudit(dir);
  const ms = Math.round(performance.now() - t0);
  console.log(JSON.stringify({ ms, filesScanned: res.map.coverage.filesScanned, truncated: res.map.coverage.truncated, findings: res.findings.length, maxRssMB: Math.round(process.resourceUsage().maxRSS / 1024) }));
  process.exit(0);
}

const cases = [
  { label: 'small', files: 200, lines: 100 },
  { label: 'medium', files: 1000, lines: 100 },
  { label: 'at default limit', files: 5000, lines: 100 },
  { label: 'over limit (20k files, truncated)', files: 20000, lines: 100 },
];
const version = JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
// Rows timed one at a time are kept here, per version, until every case has one.
const PARTIAL = path.join(tmpdir(), `archsutra-bench-rows-${version}.json`);
const only = process.argv[2] === '--case' ? Number(process.argv[3]) : null;
if (only !== null && !cases[only]) {
  console.error(`--case takes 0 to ${cases.length - 1}`);
  process.exit(2);
}
const done = only !== null && existsSync(PARTIAL) ? JSON.parse(readFileSync(PARTIAL, 'utf8')) : {};
for (const [i, c] of cases.entries()) {
  if (only !== null && i !== only) continue;
  const dir = makeRepo(c.files, c.lines);
  const r = spawnSync(process.execPath, [HERE, 'child', dir], { encoding: 'utf8' });
  rmSync(dir, { recursive: true, force: true });
  const out = JSON.parse(r.stdout.trim().split('\n').pop());
  done[i] = { ...c, ...out };
  console.log(c.label, out);
}
if (only !== null) writeFileSync(PARTIAL, JSON.stringify(done));
if (cases.some((_c, i) => !done[i])) {
  console.log(`kept ${Object.keys(done).length} of ${cases.length} cases; run the others to write the table`);
  process.exit(0);
}
rmSync(PARTIAL, { force: true });
const rows = cases.map((_c, i) => done[i]);
const env = { node: process.version, os: `${platform()} ${release()}`, cpus: cpus().length, cpuModel: cpus()[0]?.model, ramGB: Math.round(totalmem() / 2 ** 30) };
const generatedAt = new Date().toISOString();
const dest = path.join(ROOT, 'docs', 'proof');
writeFileSync(path.join(dest, 'benchmarks.json'), JSON.stringify({ generatedAt, version, env, rows }, null, 2));
// The page is written from the data; nothing on it is typed here.
spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'build-benchmarks.mjs')], { stdio: 'inherit' });
