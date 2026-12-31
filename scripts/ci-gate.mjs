#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah
// The one required check on main. Waits for every check named in .github/rulesets/ci-gate-checks.json,
// so a renamed or removed job fails here and can never drop out without anyone noticing.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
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

/**
 * The list the gate enforces: the base branch's names plus the ones the pull request adds.
 * A name may leave only with a reason in ci-gate-removals.json.
 */
export function expectedNames(base, head, removals = []) {
  const reason = new Set(removals.filter((r) => typeof r?.reason === 'string' && r.reason.trim().length >= 10).map((r) => r.name));
  const dropped = base.filter((name) => !head.includes(name));
  return {
    expected: [...new Set([...base, ...head])].filter((name) => head.includes(name) || !reason.has(name)),
    problems: dropped.filter((name) => !reason.has(name)).map((name) => `${name}: removed without a reason in ci-gate-removals.json`),
  };
}

const readJson = (root, file, fallback) => {
  const full = path.join(root, '.github/rulesets', file);
  return fallback !== undefined && !existsSync(full) ? fallback : JSON.parse(readFileSync(full, 'utf8'));
};

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { REPO, SHA, HEAD_ROOT = ROOT } = process.env;
  const { expected, problems: unexplained } = expectedNames(
    readJson(ROOT, 'ci-gate-checks.json'),
    readJson(HEAD_ROOT, 'ci-gate-checks.json'),
    readJson(HEAD_ROOT, 'ci-gate-removals.json', []),
  );
  if (unexplained.length) {
    console.error(`ci-gate failed:\n${unexplained.join('\n')}`);
    process.exit(1);
  }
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
