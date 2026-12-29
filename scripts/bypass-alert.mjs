#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah
// Open an issue when a commit reached main without a merged pull request whose ci-gate passed.
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export function bypassed(pulls, runs) {
  return !pulls.some((p) => p.merged_at) || !runs.some((r) => r.name === 'ci-gate' && r.conclusion === 'success');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { REPO, SHA } = process.env;
  const gh = (...args) => execFileSync('gh', args, { encoding: 'utf8' });
  const pulls = JSON.parse(gh('api', `repos/${REPO}/commits/${SHA}/pulls`));
  const head = pulls.find((p) => p.merged_at)?.head.sha;
  const runs = head ? JSON.parse(gh('api', `repos/${REPO}/commits/${head}/check-runs?check_name=ci-gate`)).check_runs : [];
  if (bypassed(pulls, runs)) {
    gh('issue', 'create', '--repo', REPO, '--title', `main changed without a green ci-gate: ${SHA.slice(0, 8)}`, '--body', `Commit ${SHA} reached main without a passing ci-gate check. Review it.`);
  }
}
