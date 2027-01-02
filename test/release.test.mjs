// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah
// Release guard, auto tag, smoke check and release:prepare, with a fake gh and npm.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { autotag, autotagWhenReady, guard, smoke } from '../scripts/release.mjs';
import { pin, prepare, repoFiles, stale } from '../scripts/release-prepare.mjs';

const REPO = 'o/r';
const SHA = 'a'.repeat(40);
const HEAD = 'b'.repeat(40);
const PARENT = 'c'.repeat(40);
const notFound = () => Object.assign(new Error('gh failed'), { stderr: 'gh: Not Found (HTTP 404)' });
const file = (version) => JSON.stringify({ content: Buffer.from(JSON.stringify({ version })).toString('base64') });

function fakeGh({ onMain = true, ci = 'success', gate = 'success', tagged = false, before = '1.0.0', after = '1.1.0', pr = true } = {}) {
  const calls = [];
  const gh = (args) => {
    calls.push(args.join(' '));
    const url = args[1] ?? '';
    if (url.includes('/compare/')) return JSON.stringify({ status: onMain ? 'ahead' : 'diverged' });
    if (url.includes('/actions/workflows/ci.yml/runs')) return JSON.stringify({ workflow_runs: [{ status: 'completed', conclusion: ci, created_at: '1' }] });
    if (url.endsWith(`/commits/${SHA}/pulls`)) return JSON.stringify(pr ? [{ merged_at: 'x', merge_commit_sha: SHA, head: { sha: HEAD } }] : []);
    if (url.includes('/check-runs')) return JSON.stringify({ check_runs: gate ? [{ conclusion: gate }] : [] });
    if (url.endsWith(`/commits/${SHA}`)) return JSON.stringify({ parents: [{ sha: PARENT }] });
    if (url.includes('/contents/package.json')) return file(url.endsWith(SHA) ? after : before);
    if (url.includes('/git/ref/tags/')) {
      if (tagged) return '{}';
      throw notFound();
    }
    return '';
  };
  return { gh, calls };
}

const input = { repo: REPO, sha: SHA, tag: 'v1.1.0', version: '1.1.0' };

test('the guard allows a green commit on main with a matching tag', () => {
  assert.deepEqual(guard(input, fakeGh().gh), []);
});

test('the guard stops a bad tag, a commit off main, a red commit and a missing gate', () => {
  const only = (over, options, pattern) => {
    const problems = guard({ ...input, ...over }, fakeGh(options).gh);
    assert.equal(problems.length, 1, problems.join('; '));
    assert.match(problems[0], pattern);
  };
  only({ tag: 'v9.9.9' }, {}, /differs from package\.json/);
  only({}, { onMain: false }, /not on main/);
  only({}, { ci: 'failure' }, /CI is not green/);
  only({}, { gate: 'failure' }, /ci-gate/);
  only({}, { gate: null }, /ci-gate/);
  only({}, { pr: false }, /ci-gate/);
  only({ sha: 'main' }, {}, /not a commit id/);
  only({ version: 'x' }, {}, /not digits/);
});

test('auto tag reads only parent ids, and gh output may exceed 1 MiB', () => {
  const src = readFileSync(new URL('../scripts/release.mjs', import.meta.url), 'utf8');
  assert.match(src, /maxBuffer:\s*32 \* 1024 \* 1024/);
  assert.match(src, /--jq/);
  const run = fakeGh();
  assert.equal(autotag({ repo: REPO, sha: SHA }, run.gh), 'tagged v1.1.0');
  assert.ok(run.calls.some((c) => c.includes(`/commits/${SHA}`) && c.includes('--jq')));
});

test('auto tag tags and dispatches once, only when the version rose', () => {
  const run = fakeGh();
  assert.equal(autotag({ repo: REPO, sha: SHA }, run.gh), 'tagged v1.1.0');
  assert.ok(run.calls.some((c) => c.includes('ref=refs/tags/v1.1.0')));
  assert.ok(run.calls.includes('workflow run release.yml --repo o/r --ref v1.1.0'));

  for (const [options, expected] of [[{ tagged: true }, 'v1.1.0 already exists'], [{ after: '1.0.0' }, 'no version raise'], [{ after: '0.9.0' }, 'no version raise']]) {
    const quiet = fakeGh(options);
    assert.equal(autotag({ repo: REPO, sha: SHA }, quiet.gh), expected);
    assert.ok(!quiet.calls.some((c) => c.startsWith('workflow run') || c.includes('ref=refs/tags')));
  }
});

test('auto tag creates nothing for a red commit or an unreadable tag', () => {
  const red = fakeGh({ ci: 'failure' });
  assert.throws(() => autotag({ repo: REPO, sha: SHA }, red.gh), /not tagging v1\.1\.0/);
  assert.ok(!red.calls.some((c) => c.includes('ref=refs/tags')));
  const broken = fakeGh();
  assert.throws(() => autotag({ repo: REPO, sha: SHA }, (args) => {
    if (args[1]?.includes('/git/ref/tags/')) throw new Error('HTTP 500');
    return broken.gh(args);
  }), /500/);
  assert.throws(() => autotag({ repo: REPO, sha: 'x' }, broken.gh), /not a commit id/);
});

test('auto tag does not wait when CI is already green', () => {
  const run = fakeGh();
  const pauses = [];
  assert.equal(autotagWhenReady({ repo: REPO, sha: SHA, tries: 2, pause: () => pauses.push(1) }, run.gh), 'tagged v1.1.0');
  assert.equal(pauses.length, 0);
});

test('auto tag waits while CI or ci-gate is still open, then tags', () => {
  let ci = 'queued';
  const run = fakeGh();
  const gh = (args) => {
    if ((args[1] ?? '').includes('/actions/workflows/ci.yml/runs')) {
      return JSON.stringify({ workflow_runs: [{ status: ci === 'queued' ? 'in_progress' : 'completed', conclusion: ci === 'queued' ? null : 'success', created_at: '1' }] });
    }
    return run.gh(args);
  };
  const pauses = [];
  assert.equal(autotagWhenReady({ repo: REPO, sha: SHA, tries: 3, pauseMs: 1, pause: () => { pauses.push(1); ci = 'success'; } }, gh), 'tagged v1.1.0');
  assert.equal(pauses.length, 1);
});

test('auto tag stops after the wait when CI stays red', () => {
  const red = fakeGh({ ci: 'failure' });
  assert.throws(() => autotagWhenReady({ repo: REPO, sha: SHA, tries: 2, pauseMs: 1, pause: () => {} }, red.gh), /CI is not green/);
  assert.ok(!red.calls.some((c) => c.includes('ref=refs/tags')));
});

test('auto release starts from a push or a dispatch, never from workflow_run', () => {
  const yml = readFileSync(new URL('../.github/workflows/auto-release.yml', import.meta.url), 'utf8');
  assert.match(yml, /push:\n\s+branches: \[main\]/);
  assert.match(yml, /workflow_dispatch:/);
  assert.doesNotMatch(yml, /^\s+workflow_run:/m);
  assert.match(yml, /github\.sha/);
});

test('the smoke check reports a wrong or failing install', () => {
  assert.equal(smoke('1.1.0', () => '1.1.0'), '');
  assert.match(smoke('1.1.0', () => '1.0.0'), /reports 1\.0\.0/);
  assert.match(smoke('1.1.0', () => { throw new Error('E404'); }), /E404/);
  assert.match(smoke('latest', () => ''), /digits/);
});

test('no file in the repository pins another version', () => {
  const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.deepEqual(stale(repoFiles(), version), []);
  assert.deepEqual(stale([['README.md', 'npx archsutra-ai@0.0.1 audit .']], version), ['README.md']);
  assert.deepEqual(stale([['CHANGELOG.md', 'archsutra-ai@0.0.1']], version), []);
  assert.deepEqual(stale([['data/comparison.json', '{\n  "version": "0.77.0"\n}']], version), []);
  assert.deepEqual(stale([['data/facts.json', '{\n  "version": "0.0.1"\n}']], version), ['data/facts.json']);
});

test('release:prepare updates every pin and leaves history alone', () => {
  const files = [
    ['package.json', '{\n  "version": "1.0.0",\n  "dep": { "version": "1.0.0" }\n}'],
    ['CHANGELOG.md', '## Unreleased\n\n- a\n\n## 1.0.0\n'],
    ['README.md', 'npx archsutra-ai@1.0.0 audit . **ArchSutra AI** (v1.0.0) JSON (v1.1.0) Pin `@1.0.0`'],
    ['examples/a.yml', 'with:\n  version: "1.0.0"\n'],
    ['data/facts.json', '{\n  "version": "1.0.0"\n}'],
    ['CITATION.cff', 'cff-version: 1.2.0\nversion: 0.4.1\ndate-released: 2026-01-01\n'],
    ['docs/handbook/09-compatibility-and-roadmap.md', '## 2. Host matrix (1.0.0)\n| 1.0.0 (done) | x | y |\n'],
  ];
  const out = new Map(prepare(files, '1.1.0', '2027-01-01'));
  assert.match(out.get('package.json'), /"version": "1\.1\.0",\n {2}"dep": \{ "version": "1\.0\.0"/);
  assert.match(out.get('CHANGELOG.md'), /## Unreleased\n\n## 1\.1\.0 - 2027-01-01/);
  assert.equal(out.get('README.md'), 'npx archsutra-ai@1.1.0 audit . **ArchSutra AI** (v1.1.0) JSON (v1.1.0) Pin `@1.1.0`');
  assert.equal(out.get('examples/a.yml'), 'with:\n  version: "1.1.0"\n');
  assert.equal(out.get('data/facts.json'), '{\n  "version": "1.1.0"\n}');
  assert.equal(out.get('CITATION.cff'), 'cff-version: 1.2.0\nversion: 1.1.0\ndate-released: 2027-01-01\n');
  assert.match(out.get('docs/handbook/09-compatibility-and-roadmap.md'), /Host matrix \(1\.1\.0\)\n\| 1\.0\.0 \(done\) \| x \| y \|\n\| 1\.1\.0 \(done\)/);
  assert.throws(() => prepare(files, 'v2', '2027-01-01'), /digits/);
  assert.equal(pin('README.md', 'version 0.1.3 was first', '1.1.0'), 'version 0.1.3 was first');
});
