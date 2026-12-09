#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah
/**
 * Release canary for ArchSutra AI.
 *
 * Modes:
 *   node scripts/canary.mjs --list              # require exactly 100 repos
 *   node scripts/canary.mjs --self-check        # prove a broken rule fails the canary
 *   node scripts/canary.mjs --compare a.json b.json
 *   node scripts/canary.mjs --run [--limit N]   # shallow-clone listed repos and audit (needs network)
 *
 * Unexpected finding deltas between a baseline and a candidate block a release.
 * macOS is out of scope. Ubuntu and Windows stay the CI platforms.
 */
import { createHash } from 'node:crypto';
import { promises as fs } from 'node:fs';
import { mkdtemp, rm, writeFile, mkdir, readFile, cp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const LIST = path.join(ROOT, 'docs', 'proof', 'canary', 'repos.txt');
const CLI = path.join(ROOT, 'dist', 'cli.js');

function key(f) {
  const e = f.evidence?.[0] ?? {};
  return `${f.rule}|${e.path ?? ''}|${e.startLine ?? ''}`;
}

export function findingKeys(doc) {
  return new Set((doc.findings ?? []).map(key));
}

export function compareFindings(baseline, candidate) {
  const a = findingKeys(baseline);
  const b = findingKeys(candidate);
  const added = [...b].filter((k) => !a.has(k)).sort();
  const removed = [...a].filter((k) => !b.has(k)).sort();
  return { added, removed, ok: added.length === 0 && removed.length === 0 };
}

async function loadRepos() {
  const text = await readFile(LIST, 'utf8');
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'));
}

function runCli(args, cwd, env = process.env) {
  return spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: 'utf8', env, timeout: 120_000 });
}

async function auditJson(project, cliDir = ROOT) {
  const out = path.join(project, '.canary-out');
  await mkdir(out, { recursive: true });
  const cli = path.join(cliDir, 'dist', 'cli.js');
  const res = spawnSync(process.execPath, [cli, 'audit', '.', '--output', out, '--json'], {
    cwd: project,
    encoding: 'utf8',
    timeout: 120_000,
  });
  if (res.status !== 0 && res.status !== 1) {
    throw new Error(`audit failed (${res.status}): ${res.stderr || res.stdout}`);
  }
  return JSON.parse(await readFile(path.join(out, 'findings.json'), 'utf8'));
}

async function selfCheck() {
  const dir = await mkdtemp(path.join(tmpdir(), 'archsutra-canary-'));
  const brokenRoot = await mkdtemp(path.join(tmpdir(), 'archsutra-broken-'));
  try {
    await mkdir(path.join(dir, 'src'), { recursive: true });
    await writeFile(path.join(dir, 'README.md'), '# canary\n', 'utf8');
    // Build the planted sink at runtime so this file does not trip the self-audit.
    await writeFile(path.join(dir, 'src', 'hit.js'), `${['ev', 'al'].join('')}(userInput);\n`, 'utf8');

    const good = await auditJson(dir, ROOT);
    if (!(good.findings ?? []).some((f) => f.rule === 'AS-SEC-004')) {
      throw new Error('self-check: good CLI missed AS-SEC-004 on planted eval');
    }

    await cp(path.join(ROOT, 'dist'), path.join(brokenRoot, 'dist'), { recursive: true });
    await cp(path.join(ROOT, 'package.json'), path.join(brokenRoot, 'package.json'));
    const auditJs = path.join(brokenRoot, 'dist', 'audit.js');
    let src = await readFile(auditJs, 'utf8');
    const marker = 'eval\\s*\\(';
    if (!src.includes(marker)) throw new Error('self-check: eval pattern missing from dist/audit.js');
    // Neutralise the eval opener in the AS-SEC-004 regular expression.
    src = src.replaceAll(marker, 'never_eval\\s*\\(');
    await writeFile(auditJs, src, 'utf8');

    const bad = await auditJson(dir, brokenRoot);
    if ((bad.findings ?? []).some((f) => f.rule === 'AS-SEC-004')) {
      throw new Error('self-check: broken CLI still reported AS-SEC-004');
    }
    const delta = compareFindings(good, bad);
    if (delta.ok) throw new Error('self-check: canary comparison saw no delta for a broken rule');
    if (!delta.removed.some((k) => k.startsWith('AS-SEC-004|'))) {
      throw new Error(`self-check: expected AS-SEC-004 removal, got ${JSON.stringify(delta)}`);
    }
    process.stdout.write('canary self-check: broken AS-SEC-004 caught by finding delta\n');
    return 0;
  } finally {
    await rm(dir, { recursive: true, force: true });
    await rm(brokenRoot, { recursive: true, force: true });
  }
}

async function runRemote(limit) {
  const repos = await loadRepos();
  const take = repos.slice(0, limit ?? repos.length);
  const work = await mkdtemp(path.join(tmpdir(), 'archsutra-canary-run-'));
  const summary = [];
  try {
    for (const repo of take) {
      const dest = path.join(work, repo.replace('/', '__'));
      const clone = spawnSync('git', ['clone', '--depth', '1', `https://github.com/${repo}.git`, dest], {
        encoding: 'utf8',
        timeout: 180_000,
      });
      if (clone.status !== 0) {
        summary.push({ repo, error: clone.stderr.trim().slice(0, 200) });
        continue;
      }
      try {
        const doc = await auditJson(dest, ROOT);
        summary.push({
          repo,
          findings: (doc.findings ?? []).length,
          rules: [...new Set((doc.findings ?? []).map((f) => f.rule))].sort(),
          digest: createHash('sha256').update(JSON.stringify([...(doc.findings ?? [])].map(key).sort())).digest('hex'),
        });
      } catch (e) {
        summary.push({ repo, error: String(e.message ?? e) });
      }
    }
    process.stdout.write(`${JSON.stringify({ count: take.length, summary }, null, 2)}\n`);
    return summary.some((row) => row.error) ? 1 : 0;
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

async function main(argv) {
  if (argv.includes('--list')) {
    const repos = await loadRepos();
    if (repos.length !== 100) {
      process.stderr.write(`canary list must have 100 repos, found ${repos.length}\n`);
      return 1;
    }
    const dup = repos.filter((r, i) => repos.indexOf(r) !== i);
    if (dup.length) {
      process.stderr.write(`duplicate repos: ${dup.join(', ')}\n`);
      return 1;
    }
    process.stdout.write(`canary list: 100 repos\n`);
    return 0;
  }
  if (argv.includes('--self-check')) return selfCheck();
  if (argv.includes('--compare')) {
    const i = argv.indexOf('--compare');
    const a = JSON.parse(await readFile(argv[i + 1], 'utf8'));
    const b = JSON.parse(await readFile(argv[i + 2], 'utf8'));
    const delta = compareFindings(a, b);
    process.stdout.write(`${JSON.stringify(delta, null, 2)}\n`);
    return delta.ok ? 0 : 1;
  }
  if (argv.includes('--run')) {
    const lim = argv.includes('--limit') ? Number(argv[argv.indexOf('--limit') + 1]) : undefined;
    return runRemote(Number.isFinite(lim) ? lim : undefined);
  }
  process.stderr.write('Use --list, --self-check, --compare <a.json> <b.json>, or --run [--limit N]\n');
  return 2;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main(process.argv.slice(2)).then((code) => {
    process.exitCode = code;
  }, (e) => {
    process.stderr.write(`${e.stack || e}\n`);
    process.exitCode = 1;
  });
}
