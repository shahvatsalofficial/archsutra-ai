// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah
// One planted-bad repository per delivery rule, and the real repository as the clean case.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { problems } from '../scripts/check-delivery-rules.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = path.join(ROOT, 'scripts', 'check-delivery-rules.mjs');
const JOB = { 'runs-on': 'ubuntu-latest', 'timeout-minutes': 10, steps: [{ run: 'node scripts/check-links.mjs docs' }] };
const PARAMETERS = { required_approving_review_count: 0, require_code_owner_review: false, required_review_thread_resolution: false };

function repo(t, { job = {}, owners = '* @vatsalshah-ai', parameters = {} } = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), 'archsutra-rules-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(path.join(dir, '.github', 'rulesets'), { recursive: true });
  mkdirSync(path.join(dir, '.github', 'workflows'));
  const put = (file, body) => writeFileSync(path.join(dir, '.github', file), body);
  put('CODEOWNERS', `${owners}\n`);
  put('rulesets/ci-gate-checks.json', '["check"]');
  put('rulesets/main.json', JSON.stringify({ rules: [{ type: 'pull_request', parameters: { ...PARAMETERS, ...parameters } }] }));
  put('workflows/ci.yml', JSON.stringify({ on: 'pull_request', jobs: { check: { ...JOB, ...job } } }));
  return dir;
}

test('the clean fixture and this repository pass', (t) => {
  assert.deepEqual(problems(repo(t)), []);
  assert.deepEqual(problems(ROOT), []);
  assert.equal(spawnSync(process.execPath, [SCRIPT]).status, 0);
});

test('each planted break is reported', (t) => {
  const cases = [
    [{ job: { 'runs-on': 'macos-latest' } }, /macOS/],
    [{ job: { strategy: { matrix: { os: ['ubuntu-latest', 'macos-14'] } }, 'runs-on': '${{ matrix.os }}', name: 'check' } }, /macOS/],
    [{ owners: '* @someone' }, /CODEOWNERS/],
    [{ parameters: { required_approving_review_count: 1 } }, /approvals/],
    [{ parameters: { require_code_owner_review: true } }, /code owner/],
    [{ parameters: { required_review_thread_resolution: true } }, /conversation/],
    [{ job: { environment: 'production' } }, /environment/],
    [{ job: { steps: [{ run: 'npx lhci autorun' }] } }, /live URL/],
    [{ job: { steps: [{ run: 'node scripts/check-links.mjs https://example.com' }] } }, /live URL/],
    [{ job: { 'timeout-minutes': 11 } }, /timeout-minutes/],
    [{ job: { 'timeout-minutes': undefined } }, /timeout-minutes/],
  ];
  for (const [options, pattern] of cases) {
    const dir = repo(t, options);
    assert.match(problems(dir).join('\n'), pattern);
    assert.equal(spawnSync(process.execPath, [SCRIPT, dir]).status, 1);
  }
});

test('a missing or unreadable input is NOT_RUN, never a pass', (t) => {
  const dir = repo(t);
  rmSync(path.join(dir, '.github', 'CODEOWNERS'));
  const run = spawnSync(process.execPath, [SCRIPT, dir], { encoding: 'utf8' });
  assert.equal(run.status, 1);
  assert.match(run.stderr, /NOT_RUN/);
});

test('the check is required and the rules are written down', () => {
  const read = (file) => readFileSync(path.join(ROOT, file), 'utf8');
  assert.ok(JSON.parse(read('.github/rulesets/ci-gate-checks.json')).includes('Delivery rules'));
  for (const file of ['AGENTS.md', 'CONTRIBUTING.md']) assert.match(read(file), /^## Delivery rules$/m);
});
