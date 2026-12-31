#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah
//
// ArchSutra next to other tools on the same code. Repository code is never executed: tools only read files.
//   node scripts/compare.mjs <workdir>
//   node scripts/compare.mjs <workdir> --target fixtures/clean-service
// A tool that is not installed is written as NOT_MEASURED. Writes docs/proof/comparison/results.json, then the page.
// --target replaces the rows for that one target and keeps the others, so a slow machine can measure one target at a time.

import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const work = path.resolve(process.argv[2] ?? '');
const targetFlag = process.argv.indexOf('--target');
const only = targetFlag === -1 ? null : process.argv[targetFlag + 1];
if (!process.argv[2] || (targetFlag !== -1 && !only)) {
  console.error('usage: compare.mjs <workdir> [--target <name>]');
  process.exit(2);
}

const { runAudit } = await import(pathToFileURL(path.join(ROOT, 'dist', 'audit.js')).href);
const targets = JSON.parse(readFileSync(path.join(ROOT, 'data', 'comparison-targets.json'), 'utf8'));
const version = JSON.parse(readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;

/** Node on Windows will not start a .cmd shim. dependency-cruiser is started through its own script instead. */
function depcruiseScript() {
  for (const dir of (process.env.PATH ?? '').split(path.delimiter)) {
    const file = path.join(dir, 'node_modules', 'dependency-cruiser', 'bin', 'dependency-cruiser.mjs');
    if (existsSync(file)) return file;
    const nested = path.join(dir, '..', 'dependency-cruiser', 'bin', 'dependency-cruiser.mjs');
    if (existsSync(nested)) return nested;
  }
  return null;
}

const run = (cmd, args, opts = {}) => {
  if (cmd === 'depcruise' && process.platform === 'win32') {
    const script = depcruiseScript();
    if (!script) return { status: 1, stdout: '', error: new Error('missing') };
    return spawnSync(process.execPath, [script, ...args], { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, shell: false, timeout: 60000, ...opts });
  }
  return spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, shell: false, timeout: 60000, ...opts });
};
const installed = (cmd, args) => run(cmd, args).status === 0;

function spots(list) {
  return list.filter((s) => s.path && Number.isInteger(s.line));
}

async function archsutra(dir) {
  const t0 = performance.now();
  const findings = (await runAudit(dir)).findings.flatMap((f) => f.evidence.map((e) => ({ path: e.path, line: e.startLine })));
  return { ms: Math.round(performance.now() - t0), findings: spots(findings) };
}

const TOOLS = [
  {
    name: 'Semgrep',
    ok: () => installed('semgrep', ['--version']),
    scan(dir) {
      const r = run('semgrep', ['scan', '--config', 'p/default', '--json', '--quiet', '--metrics=off', '--timeout', '20', dir], { env: { ...process.env, SEMGREP_SEND_METRICS: 'off' } });
      return (JSON.parse(r.stdout).results ?? []).map((x) => ({ path: path.relative(dir, x.path).split(path.sep).join('/'), line: x.start.line }));
    },
  },
  {
    name: 'gitleaks',
    ok: () => installed('gitleaks', ['version']),
    scan(dir) {
      const out = path.join(work, 'gitleaks.json');
      run('gitleaks', ['dir', dir, '--report-format', 'json', '--report-path', out, '--no-banner', '--exit-code', '0']);
      return JSON.parse(readFileSync(out, 'utf8')).map((x) => ({ path: path.relative(dir, path.resolve(dir, x.File)).split(path.sep).join('/'), line: x.StartLine }));
    },
  },
  {
    name: 'Trivy',
    ok: () => installed('trivy', ['--version']),
    scan(dir) {
      // Secret and misconfiguration checks are built in. Vulnerability matching needs a downloaded database and stays out of this count.
      const r = run('trivy', ['fs', '--quiet', '--format', 'json', '--scanners', 'secret,misconfig', '--skip-db-update', '--offline-scan', '--disable-telemetry', dir]);
      const results = JSON.parse(r.stdout).Results ?? [];
      return results.flatMap((x) => [...(x.Secrets ?? []), ...(x.Misconfigurations ?? [])].map((f) => ({ path: String(x.Target).split(path.sep).join('/'), line: f.StartLine ?? f.CauseMetadata?.StartLine ?? 1 })));
    },
  },
  {
    name: 'dependency-cruiser',
    ok: () => installed('depcruise', ['--version']),
    scan(dir) {
      // A directory argument cruised nothing on this setup. Pass the source files.
      const files = sourceFiles(dir).slice(0, 400);
      if (!files.length) return [];
      const config = path.join(ROOT, 'data', 'depcruise-compare.json');
      const r = run('depcruise', ['--config', config, '--output-type', 'json', ...files], { cwd: dir });
      const summary = JSON.parse(r.stdout).summary ?? {};
      if (!summary.totalCruised) throw new Error('dependency-cruiser cruised no files');
      return (summary.violations ?? []).map((v) => ({ path: v.from, line: 1 }));
    },
  },
];

function sourceFiles(dir, base = dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === '.git' || name === 'dist') continue;
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) sourceFiles(full, base, out);
    else if (/\.(cjs|mjs|js|jsx|ts|tsx)$/.test(name)) out.push(path.relative(base, full).split(path.sep).join('/'));
  }
  return out;
}

function overlap(a, b) {
  const near = (x, y) => x.path === y.path && Math.abs(x.line - y.line) <= 2;
  const both = a.filter((x) => b.some((y) => near(x, y))).length;
  return { both, archsutraOnly: a.length - both, otherOnly: b.filter((y) => !a.some((x) => near(x, y))).length };
}

function checkout(repo) {
  const dir = path.join(work, repo.name.replace('/', '__'));
  if (existsSync(dir)) return dir;
  mkdirSync(dir, { recursive: true });
  const git = (...args) => run('git', ['-C', dir, ...args]);
  git('init', '--quiet');
  git('remote', 'add', 'origin', `https://github.com/${repo.name}.git`);
  const fetched = git('fetch', '--quiet', '--depth', '1', 'origin', repo.sha);
  if (fetched.status !== 0 || git('checkout', '--quiet', 'FETCH_HEAD').status !== 0) return null;
  return dir;
}

mkdirSync(work, { recursive: true });
const places = [
  ...targets.fixtures.map((name) => ({ target: `fixtures/${name}`, dir: path.join(ROOT, 'fixtures', name) })),
  ...targets.repos.map((repo) => ({ target: `${repo.name}@${repo.sha.slice(0, 7)}`, dir: checkout(repo) })),
];

const rows = [];
for (const place of places.filter((p) => !only || p.target === only)) {
  if (!place.dir) {
    rows.push({ target: place.target, tool: 'all', error: 'clone failed' });
    continue;
  }
  const ours = await archsutra(place.dir);
  for (const tool of TOOLS) {
    if (!tool.ok()) {
      rows.push({ target: place.target, tool: tool.name, status: 'NOT_MEASURED', reason: `${tool.name} is not installed` });
      continue;
    }
    const t0 = performance.now();
    let theirs;
    try {
      theirs = spots(tool.scan(place.dir));
    } catch {
      rows.push({ target: place.target, tool: tool.name, status: 'NOT_MEASURED', reason: `${tool.name} output unreadable` });
      continue;
    }
    rows.push({ target: place.target, tool: tool.name, archsutra: ours.findings.length, other: theirs.length, ...overlap(ours.findings, theirs), archsutraMs: ours.ms, otherMs: Math.round(performance.now() - t0) });
  }
}

if (only && !rows.length) {
  console.error(`no target named ${only}`);
  process.exit(2);
}
const out = path.join(ROOT, 'docs', 'proof', 'comparison');
mkdirSync(out, { recursive: true });
const previous = only && existsSync(path.join(out, 'results.json')) ? JSON.parse(readFileSync(path.join(out, 'results.json'), 'utf8')).rows.filter((r) => r.target !== only) : [];
const order = places.map((p) => p.target);
const merged = [...previous, ...rows].sort((a, b) => order.indexOf(a.target) - order.indexOf(b.target));
writeFileSync(path.join(out, 'results.json'), `${JSON.stringify({ generatedAt: new Date().toISOString(), archsutraVersion: version, match: 'same file, lines within 2', rows: merged }, null, 2)}\n`);
const built = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'comparison.mjs')], { stdio: 'inherit' });
process.exit(built.status ?? 1);
