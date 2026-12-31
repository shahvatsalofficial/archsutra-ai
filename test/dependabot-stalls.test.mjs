// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { parse } from 'yaml';
import { firstNpmMerge, healed, stuck } from '../scripts/dependabot-report.mjs';
import { planUpdates, updateBehind } from '../scripts/update-behind.mjs';

const pr = (number, mergeStateStatus, extra = {}) => ({
  number, mergeStateStatus, createdAt: `2026-01-0${number}`, autoMergeRequest: {}, comments: [], labels: [], statusCheckRollup: [], ...extra,
});

test('behind: only the oldest one with auto-merge is updated', () => {
  const prs = [pr(3, 'BEHIND'), pr(2, 'BEHIND'), pr(1, 'BEHIND', { autoMergeRequest: null })];
  assert.equal(planUpdates(prs).update, 2);
  assert.equal(planUpdates([pr(1, 'CLEAN')]).update, null);
  assert.equal(stuck(pr(1, 'BEHIND')), null);
});

test('conflict: rebase asked once with the app, labelled without it', () => {
  assert.deepEqual(planUpdates([pr(1, 'DIRTY')]).rebase, [1]);
  assert.deepEqual(planUpdates([pr(1, 'DIRTY', { comments: [{ body: '@dependabot rebase' }] })]).rebase, []);
  assert.equal(stuck(pr(1, 'DIRTY'), { hasApp: true }), null);
  assert.match(stuck(pr(1, 'DIRTY')), /conflicts/);
});

test('missing app: NOT_RUN and no gh call at all', () => {
  const calls = [];
  const gh = (args) => { calls.push(args.join(' ')); return JSON.stringify([pr(1, 'BEHIND'), pr(2, 'DIRTY')]); };
  assert.match(updateBehind('o/r', { hasApp: false, gh }), /^NOT_RUN/);
  assert.equal(calls.length, 0);
  updateBehind('o/r', { hasApp: true, gh });
  assert.ok(calls.includes('api -X PUT repos/o/r/pulls/1/update-branch'));
  assert.ok(calls.some((c) => c.startsWith('pr comment 2')));
  assert.ok(!calls.some((c) => c.startsWith('pr merge')));
});

test('failed check is flagged; green again loses the label', () => {
  const failed = [{ name: 't', conclusion: 'FAILURE', detailsUrl: 'u' }];
  assert.match(stuck(pr(1, 'BLOCKED', { statusCheckRollup: failed })), /"t" failed/);
  const labelled = { labels: [{ name: 'needs-human' }] };
  assert.equal(healed(pr(1, 'CLEAN', { ...labelled, statusCheckRollup: [{ conclusion: 'SUCCESS' }] })), true);
  assert.equal(healed(pr(1, 'CLEAN', { ...labelled, statusCheckRollup: failed })), false);
  assert.equal(healed(pr(1, 'CLEAN', labelled)), false);
});

test('mixed group and major: groups hold patch and minor only, so a major is on its own', () => {
  const config = parse(readFileSync('.github/dependabot.yml', 'utf8'));
  for (const update of config.updates) {
    for (const [name, group] of Object.entries(update.groups ?? {})) assert.deepEqual(group['update-types'], ['minor', 'patch'], name);
  }
});

test('the token job checks out main only and there is no pull_request_target', () => {
  const text = readFileSync('.github/workflows/dependabot-update.yml', 'utf8');
  assert.doesNotMatch(text, /pull_request|ref:/);
});

test('first npm merge is recorded with its number and check results', () => {
  assert.equal(firstNpmMerge([{ number: 1, mergedAt: '1', files: [{ path: '.github/workflows/ci.yml' }] }]), null);
  const record = firstNpmMerge([{ number: 9, mergedAt: '2', files: [{ path: 'package.json' }], statusCheckRollup: [{ name: 'test', conclusion: 'SUCCESS' }] }]);
  assert.match(record.body, /#9[\s\S]*test: SUCCESS/);
});
