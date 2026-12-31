// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { decide } from '../scripts/automerge-policy.mjs';
import { bypassed } from '../scripts/bypass-alert.mjs';
import { changes } from '../scripts/package-contents.mjs';
import { evaluate } from '../scripts/ci-gate.mjs';
import { stuck, summary } from '../scripts/dependabot-report.mjs';
import { diff, load } from '../scripts/check-repo-settings.mjs';

const patch = 'version-update:semver-patch';
const minor = 'version-update:semver-minor';
const base = {
  ecosystem: 'npm_and_yarn', updateType: patch, files: ['package.json', 'package-lock.json'],
  basePkg: { devDependencies: { a: '1.0.0' } }, headPkg: { devDependencies: { a: '1.0.1' } },
  baseLock: { packages: {} }, headLock: { packages: {} },
};

test('automerge: patch and minor dev updates merge', () => {
  assert.equal(decide(base).merge, true);
  assert.equal(decide({ ...base, updateType: minor }).merge, true);
});

test('automerge: everything risky waits', () => {
  const no = (change) => assert.equal(decide({ ...base, ...change }).merge, false, JSON.stringify(change));
  no({ updateType: 'version-update:semver-major' });
  no({ updateType: '' });
  no({ ecosystem: 'github_actions' });
  no({ files: ['package.json', 'src/cli.ts'] });
  no({ files: [] });
  no({ headPkg: { devDependencies: { a: '1.0.1', b: '1.0.0' } } });
  no({ updateType: minor, basePkg: { dependencies: { a: '1.0.0' } }, headPkg: { dependencies: { a: '1.1.0' } } });
  no({ headLock: { packages: { 'node_modules/a': { version: '1.0.1', deprecated: 'gone' } } } });
});

test('ci-gate: passes only when every named check succeeded', () => {
  const ok = { name: 'test', status: 'completed', conclusion: 'success' };
  assert.equal(evaluate(['test'], [ok]).state, 'pass');
  assert.equal(evaluate(['test', 'renamed'], [ok]).state, 'wait');
  assert.equal(evaluate(['test'], [{ ...ok, conclusion: 'failure' }]).state, 'fail');
  assert.equal(evaluate(['test'], [{ ...ok, conclusion: 'skipped' }]).state, 'fail');
  assert.equal(evaluate(['test'], [ok, { name: 'new', status: 'completed', conclusion: 'failure' }]).state, 'fail');
  assert.equal(evaluate(['test'], [ok, { name: 'new', status: 'in_progress', conclusion: null }]).state, 'wait');
});

test('ci-gate list names jobs that exist', () => {
  const names = JSON.parse(readFileSync('.github/rulesets/ci-gate-checks.json', 'utf8'));
  // 21 since npm audit and OSV left the pull request gate (they run on main and on schedule).
  assert.ok(names.length >= 21 && names.includes('dco'));
});

test('dependabot report flags a failed check once and lists work', () => {
  const pr = { number: 1, title: 'deps: a', labels: [], statusCheckRollup: [{ name: 't', conclusion: 'FAILURE', detailsUrl: 'u' }] };
  assert.match(stuck(pr), /"t" failed: u/);
  assert.equal(stuck({ ...pr, labels: [{ name: 'needs-human' }] }), null);
  assert.equal(stuck({ ...pr, statusCheckRollup: [] }), null);
  assert.match(summary([pr], []), /#1 deps: a/);
});

test('drift check: extra live keys are fine, changed or missing rules are not', () => {
  const want = load('main.json');
  assert.deepEqual(diff(want, { ...structuredClone(want), id: 1 }), []);
  const live = structuredClone(want);
  live.rules = live.rules.filter((r) => r.type !== 'deletion');
  assert.ok(diff(want, live).length > 0);
  assert.ok(diff({ a: true }, { a: false }).length > 0);
});

test('package contents: an added or removed file is caught, same files are clean', () => {
  assert.deepEqual(changes(['a'], ['a']), { added: [], removed: [] });
  assert.deepEqual(changes(['a', 'b'], ['a', 'c']), { added: ['c'], removed: ['b'] });
});

test('bypass alert: quiet only for a merged pull request with a green ci-gate', () => {
  const pull = { merged_at: 'x' };
  const gate = { name: 'ci-gate', conclusion: 'success' };
  assert.equal(bypassed([pull], [gate]), false);
  assert.equal(bypassed([], [gate]), true);
  assert.equal(bypassed([pull], [{ ...gate, conclusion: 'failure' }]), true);
});
