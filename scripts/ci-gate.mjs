#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah
// The one required check on main. Waits for every check named in .github/rulesets/ci-gate-checks.json,
// so a renamed or removed job fails here and can never drop out without anyone noticing.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const IGNORE = new Set(['ci-gate', 'automerge', 'package-contents']);
const BAD = new Set(['failure', 'cancelled', 'timed_out', 'action_required', 'startup_failure', 'stale']);

/** @returns {{ state: 'pass'|'fail'|'wait', problems: string[] }} */
export function evaluate(expected, runs) {
  const failed = runs.filter((r) => !IGNORE.has(r.name) && BAD.has(r.conclusion)).map((r) => `${r.name}: ${r.conclusion}`);
  for (const name of expected) {
    if (runs.some((r) => r.name === name && r.status === 'completed' && r.conclusion !== 'success' && !BAD.has(r.conclusion))) failed.push(`${name}: not successful`);
  }
  if (failed.length) return { state: 'fail', problems: failed };
  const missing = expected.filter((name) => !runs.some((r) => r.name === name && r.conclusion === 'success'));
  const running = runs.filter((r) => !IGNORE.has(r.name) && r.status !== 'completed').map((r) => r.name);
  if (missing.length || running.length) return { state: 'wait', problems: [...new Set([...missing, ...running])] };
  return { state: 'pass', problems: [] };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { REPO, SHA } = process.env;
  const expected = JSON.parse(readFileSync(path.join(ROOT, '.github/rulesets/ci-gate-checks.json'), 'utf8'));
  const deadline = Date.now() + 25 * 60_000;
  for (;;) {
    const out = execFileSync('gh', ['api', '--paginate', `repos/${REPO}/commits/${SHA}/check-runs?filter=latest&per_page=100`,
      '--jq', '.check_runs[] | {name, status, conclusion}'], { encoding: 'utf8' });
    const { state, problems } = evaluate(expected, out.split('\n').filter(Boolean).map((l) => JSON.parse(l)));
    if (state === 'pass') { console.log(`All ${expected.length} required checks passed.`); break; }
    if (state === 'fail' || Date.now() > deadline) {
      console.error(`ci-gate ${state === 'fail' ? 'failed' : 'timed out waiting'}:\n${problems.join('\n')}`);
      process.exit(1);
    }
    await new Promise((resolve) => setTimeout(resolve, 20_000));
  }
}
