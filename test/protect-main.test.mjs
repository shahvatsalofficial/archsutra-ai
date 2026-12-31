// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { apply } from '../scripts/apply-ruleset.mjs';
import { checkNames, compare, run } from '../scripts/check-gate-list.mjs';
import { DRIFT_TITLE, load, reportDrift } from '../scripts/check-repo-settings.mjs';
import { expectedNames } from '../scripts/ci-gate.mjs';

test('gate list matches the jobs that pull requests create', () => {
  assert.deepEqual(run('.'), []);
});

test('gate list check: matrix names expand, and a missing or unknown name fails', () => {
  const workflow = `
on:
  pull_request:
jobs:
  t:
    strategy:
      matrix:
        os: [a, b]
        node: [1]
        include:
          - os: a
            node: latest
    steps: []
  p:
    name: Pack (\${{ matrix.os }})
    strategy:
      matrix:
        os: [a]
    steps: []
  main-only:
    if: github.event_name != 'pull_request'
    steps: []
`;
  const names = checkNames(workflow);
  assert.deepEqual(names, ['t (a, 1)', 't (b, 1)', 't (a, latest)', 'Pack (a)']);
  assert.deepEqual(compare(names, names), []);
  assert.equal(compare(names.slice(1), names).length, 1);
  assert.equal(compare([...names, 'ghost'], names).length, 1);
  assert.deepEqual(checkNames('on: push\njobs:\n  a:\n    steps: []\n'), []);
});

test('ci-gate: a pull request can add a name, and removes one only with a reason', () => {
  assert.deepEqual(expectedNames(['a', 'b'], ['a', 'b', 'c']), { expected: ['a', 'b', 'c'], problems: [] });
  const planted = expectedNames(['a', 'b'], ['a']);
  assert.deepEqual(planted.expected, ['a', 'b']);
  assert.equal(planted.problems.length, 1);
  assert.equal(expectedNames(['a', 'b'], ['a'], [{ name: 'b', reason: '' }]).problems.length, 1);
  assert.deepEqual(expectedNames(['a', 'b'], ['a'], [{ name: 'b', reason: 'the job was merged into a' }]), { expected: ['a'], problems: [] });
});

test('main ruleset: no comment blocking, no required approval, code scanning blocks', () => {
  const rules = Object.fromEntries(load('main.json').rules.map((r) => [r.type, r.parameters]));
  assert.equal(rules.pull_request.required_review_thread_resolution, false);
  assert.equal(rules.pull_request.required_approving_review_count, 0);
  assert.deepEqual(rules.code_scanning.code_scanning_tools, [{ tool: 'CodeQL', security_alerts_threshold: 'high_or_higher', alerts_threshold: 'errors' }]);
});

test('apply-ruleset writes only with --apply', () => {
  const calls = [];
  const call = (_repo, endpoint, method) => calls.push(`${method} ${endpoint}`);
  const find = () => { calls.push('read'); return null; };
  apply('o/r', false, call, find, () => {});
  assert.deepEqual(calls, []);
  apply('o/r', true, call, find, () => {});
  for (const want of ['POST rulesets', 'PUT vulnerability-alerts', 'PUT private-vulnerability-reporting', 'PATCH ']) {
    assert.ok(calls.includes(want), want);
  }
});

test('drift keeps one issue: created once, then updated', () => {
  const calls = [];
  const gh = (existing) => (args) => { calls.push(args[1]); return args[1] === 'list' ? JSON.stringify(existing) : ''; };
  assert.equal(reportDrift([], gh([])), 'none');
  assert.equal(reportDrift(['x'], gh([])), 'created');
  assert.equal(reportDrift(['x'], gh([{ number: 7, title: DRIFT_TITLE }])), 'updated');
  assert.deepEqual(calls, ['list', 'create', 'list', 'edit']);
});

test('workflow lint job rejects the planted bad workflow', () => {
  const lint = readFileSync('.github/workflows/security.yml', 'utf8');
  assert.match(lint, /actionlint" fixtures\/bad-workflow\/ci\.yml[^\n]*\n\s*\[ "\$code" = 1 \]/);
});
