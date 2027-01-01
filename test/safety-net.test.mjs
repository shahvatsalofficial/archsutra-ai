// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { COMMANDS, maintain } from '../scripts/maintain.mjs';
import { ciState, releaseAllowed, STOP_PREFIX, sweep } from '../scripts/safety-net.mjs';

const sha = 'a'.repeat(40);
const run = (conclusion, status = 'completed') => ({ status, conclusion, created_at: '2026-01-01T00:00:00Z', html_url: 'https://example.test/run' });

function fake({ author = 'dependabot[bot]', runs = [], fail = false } = {}) {
  const calls = [];
  const gh = (args) => {
    calls.push(args.join(' '));
    if (args[0] === 'api' && args[1].endsWith('commits/main')) {
      if (fail) throw new Error('HTTP 502');
      return JSON.stringify({ sha, author: { login: author } });
    }
    if (args[0] === 'api') return JSON.stringify({ workflow_runs: runs });
    if (args[0] === 'issue' && args[1] === 'list') return '[]';
    if (args[0] === 'pr' && args[1] === 'list') return JSON.stringify([{ number: 4, autoMergeRequest: {} }, { number: 5, autoMergeRequest: null }]);
    return 'https://example.test/pr/9';
  };
  const git = (args) => { calls.push(`git ${args.join(' ')}`); return ''; };
  return { calls, deps: { gh, git, canOpenPr: true }, ran: (prefix) => calls.filter((c) => c.startsWith(prefix)) };
}

test('red bot commit: auto-merge stops, one issue, a revert pull request, no force push', () => {
  const f = fake({ runs: [run('failure')] });
  assert.equal(sweep('o/r', f.deps), 'revert');
  assert.equal(f.ran(`issue create --title ${STOP_PREFIX}`).length, 1);
  assert.equal(f.ran('pr merge 4 --disable-auto').length, 1);
  assert.equal(f.ran('pr merge 5').length, 0);
  assert.equal(f.ran('pr create').length, 1);
  assert.ok(!f.calls.some((c) => c.includes('--force') || / -f\b/.test(c)));
});

test('red bot commit without an app token: issue and stop, revert is NOT_RUN', () => {
  const f = fake({ runs: [run('failure')] });
  assert.equal(sweep('o/r', { ...f.deps, canOpenPr: false }), 'revert');
  assert.equal(f.ran('issue create').length, 1);
  assert.equal(f.ran('pr create').length + f.ran('git ').length, 0);
});

test('red human commit: issue only, never reverted', () => {
  const f = fake({ author: 'shahvatsalofficial', runs: [run('failure')] });
  assert.equal(sweep('o/r', f.deps), 'issue');
  assert.equal(f.ran('issue create').length, 1);
  assert.equal(f.ran('pr ').length + f.ran('git ').length, 0);
});

test('green commit starts auto-release; running commit does nothing; missing CI is dispatched', () => {
  const green = fake({ runs: [run('success')] });
  assert.equal(sweep('o/r', green.deps), 'nothing');
  assert.equal(green.ran('workflow run auto-release.yml').length, 1);
  const running = fake({ runs: [run(null, 'in_progress')] });
  assert.equal(sweep('o/r', running.deps), 'nothing');
  assert.equal(running.calls.length, 2);
  const f = fake();
  assert.equal(sweep('o/r', f.deps), 'dispatch');
  assert.equal(f.ran('workflow run ci.yml').length, 1);
  assert.equal(f.ran('workflow run auto-release.yml').length, 0);
});

test('API error: nothing merged, an issue that stops auto-merge is opened', () => {
  const f = fake({ fail: true });
  assert.equal(sweep('o/r', f.deps), 'error');
  assert.equal(f.ran(`issue create --title ${STOP_PREFIX}`).length, 1);
  assert.equal(f.ran('pr ').length, 0);
});

test('no release unless CI is green for that commit', () => {
  assert.equal(releaseAllowed('o/r', sha, fake({ runs: [run('success')] }).deps.gh), true);
  for (const runs of [[run('failure')], [], [run(null, 'queued')]]) {
    assert.equal(releaseAllowed('o/r', sha, fake({ runs }).deps.gh), false);
  }
  assert.equal(releaseAllowed('o/r', 'main', fake().deps.gh), false);
  assert.equal(ciState([{ ...run('success'), created_at: '2025' }, run('failure')]), 'red');
});

test('manual path: every command calls gh and is listed in CONTRIBUTING', () => {
  const guide = readFileSync('CONTRIBUTING.md', 'utf8');
  const expected = { merge: 'pr merge 7 --squash', close: 'pr close 7', rebase: 'pr comment 7', revert: 'pr revert 7', stop: 'variable set AUTOMERGE_ENABLED --body false', restart: 'variable set AUTOMERGE_ENABLED --body true' };
  assert.deepEqual(COMMANDS, Object.keys(expected));
  for (const verb of COMMANDS) {
    const calls = [];
    maintain(verb, '7', (args) => { calls.push(args.join(' ')); return args[1] === 'list' ? JSON.stringify([{ number: 3, title: `${STOP_PREFIX} x` }]) : ''; });
    assert.ok(calls[0].startsWith(expected[verb]), `${verb}: ${calls[0]}`);
    if (verb === 'restart') assert.ok(calls.includes('issue close 3'));
    assert.match(guide, new RegExp(`npm run maintain -- ${verb}\\b`), verb);
  }
  assert.throws(() => maintain('merge', '7; rm -rf /', () => ''));
  assert.throws(() => maintain('delete', '7', () => ''));
});

test('CI can be dispatched, release and auto-merge honour the net', () => {
  const read = (f) => readFileSync(`.github/workflows/${f}`, 'utf8');
  assert.match(read('ci.yml'), /^ {2}workflow_dispatch:/m);
  assert.match(read('release.yml'), /release\.mjs guard "\$GITHUB_REF_NAME" "\$GITHUB_SHA"/);
  assert.match(read('dependabot-automerge.yml'), /Auto-merge stopped:/);
  assert.match(read('auto-release.yml'), /^ {2}workflow_dispatch:/m);
});
