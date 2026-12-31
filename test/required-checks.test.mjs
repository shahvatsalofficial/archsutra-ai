// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fromNpmAudit, fromSarif, main, plan } from '../scripts/advisory-issues.mjs';
import { runtimeDownloads } from '../scripts/check-required-jobs.mjs';
import { evaluate } from '../scripts/ci-gate.mjs';

const tmp = mkdtempSync(path.join(os.tmpdir(), 'as-req-'));
process.on('exit', () => rmSync(tmp, { recursive: true, force: true }));
const file = (name, data) => {
  const p = path.join(tmp, name);
  writeFileSync(p, typeof data === 'string' ? data : JSON.stringify(data));
  return p;
};
const run = (...args) => spawnSync(process.execPath, args, { encoding: 'utf8' });

test('perf gate: slow is reported and passes, a crash fails', () => {
  const budget = file('budget.json', { maxMs: -1, fixture: 'fixtures/brownfield-monolith' });
  const slow = run('scripts/perf-gate.mjs', budget, file('ok.cjs', 'console.log("report")'));
  assert.equal(slow.status, 0, slow.stderr);
  assert.match(slow.stdout, /SLOW \(report only\)/);
  assert.equal(run('scripts/perf-gate.mjs', budget, file('crash.cjs', 'throw new Error("boom")')).status, 1);
  assert.equal(run('scripts/perf-gate.mjs', budget, file('error.cjs', 'process.exit(5)')).status, 1);
});

test('SARIF validator: stored schema accepts a good file and rejects a planted bad one', () => {
  const good = { version: '2.1.0', runs: [{ tool: { driver: { name: 'x' } }, results: [] }] };
  assert.equal(run('scripts/check-sarif.mjs', file('good.sarif', good)).status, 0);
  assert.equal(run('scripts/check-sarif.mjs', file('bad.sarif', { version: '2.1.0', runs: [{}] })).status, 1);
  assert.equal(run('scripts/check-sarif.mjs', path.join(tmp, 'missing.sarif')).status, 1);
});

test('pull request workflows download nothing at run time', () => {
  for (const f of readdirSync('.github/workflows')) {
    assert.deepEqual(runtimeDownloads(readFileSync(`.github/workflows/${f}`, 'utf8')), [], f);
  }
  const bad = 'on:\n  pull_request:\njobs:\n  a:\n    steps:\n      - run: curl -s x\n      - run: wget x\n      - run: npx --yes y\n';
  assert.equal(runtimeDownloads(bad).length, 3);
  assert.equal(runtimeDownloads(bad.replace('pull_request', 'schedule')).length, 0);
  assert.equal(run('scripts/check-required-jobs.mjs').status, 0);
});

const advisory = (name, id) => ({ name, via: [{ name, severity: 'high', title: `bad ${name} @someone`, url: `https://github.com/advisories/${id}` }] });
const two = { vulnerabilities: { a: advisory('a', 'GHSA-aaaa-aaaa-aaaa'), b: advisory('b', 'GHSA-bbbb-bbbb-bbbb') } };

test('two advisories: a pull request that fixes one can pass the gate', () => {
  assert.equal(fromNpmAudit(two).length, 2);
  const security = readFileSync('.github/workflows/security.yml', 'utf8');
  for (const job of ['npm-audit', 'osv', 'advisories']) {
    const block = security.split(new RegExp(`^  ${job}:$`, 'm'))[1]?.split(/^  [\w-]+:$/m)[0];
    assert.match(block ?? '', /if: .*github\.event_name != 'pull_request'/, job);
  }
  const expected = JSON.parse(readFileSync('.github/rulesets/ci-gate-checks.json', 'utf8'));
  assert.ok(!expected.some((n) => /npm audit|OSV/.test(n)));
  assert.ok(expected.includes('Dependency review (new vulnerable or copyleft dependencies)'));
  const runs = expected.map((name) => ({ name, status: 'completed', conclusion: 'success' }));
  const skipped = { name: 'npm audit and registry signatures', status: 'completed', conclusion: 'skipped' };
  assert.equal(evaluate(expected, [...runs, skipped]).state, 'pass');
  // The old setup: the audit ran on the pull request and the second advisory kept it red.
  assert.equal(evaluate(expected, [...runs, { ...skipped, conclusion: 'failure' }]).state, 'fail');
});

test('advisory issues: one per advisory, aliases merged, open ones skipped', () => {
  const sarif = {
    runs: [{
      tool: { driver: { rules: [
        { id: 'CVE-2026-1111', deprecatedIds: ['GHSA-aaaa-aaaa-aaaa'], shortDescription: { text: 'a' } },
        { id: 'CVE-2026-2222', shortDescription: { text: 'not found here' } },
      ] } },
      results: [{ ruleId: 'CVE-2026-1111' }],
    }],
  };
  const all = [...fromNpmAudit(two), ...fromSarif(sarif)];
  assert.equal(plan(all, []).length, 2);
  assert.equal(plan(all, ['Dependency advisory GHSA-bbbb-bbbb-bbbb']).length, 1);

  const calls = [];
  const gh = (args) => { calls.push(args); return '[]'; };
  assert.equal(main([file('audit.json', two), file('osv.sarif', sarif)], gh), 2);
  assert.equal(calls.filter((c) => c[1] === 'create').length, 2);
  assert.ok(!calls.some((c) => c.join(' ').includes('@someone')));
});

test('advisory issues: unreadable input is NOT_RUN, never clean', () => {
  assert.throws(() => fromNpmAudit({ error: { code: 'ENETUNREACH' } }));
  assert.throws(() => fromSarif({}));
  const res = run('scripts/advisory-issues.mjs', file('broken.json', '{'));
  assert.equal(res.status, 1);
  assert.match(res.stderr, /NOT_RUN/);
  assert.equal(run('scripts/advisory-issues.mjs').status, 1);
});
