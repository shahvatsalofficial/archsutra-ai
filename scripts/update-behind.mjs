#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah
//
// Keep safe Dependabot pull requests moving: update the oldest behind one that has auto-merge on, and
// ask Dependabot to rebase conflicting ones. Needs a GitHub App token, because a branch updated with
// the workflow token starts no checks. No pull request code is checked out or run.

import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const REBASE = '@dependabot rebase';

export function planUpdates(prs) {
  const oldest = [...prs].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return {
    // One per run: after it merges, the others are behind again anyway.
    update: oldest.find((p) => p.autoMergeRequest && p.mergeStateStatus === 'BEHIND')?.number ?? null,
    rebase: oldest
      .filter((p) => p.mergeStateStatus === 'DIRTY' && p.comments?.at(-1)?.body.trim() !== REBASE)
      .map((p) => p.number),
  };
}

export function updateBehind(repo, { hasApp, gh = (args) => execFileSync('gh', args, { encoding: 'utf8' }) }) {
  if (!hasApp) return 'NOT_RUN: no GitHub App token; pull requests wait, nothing is merged';
  const prs = JSON.parse(gh(['pr', 'list', '--repo', repo, '--author', 'app/dependabot', '--state', 'open', '--limit', '100',
    '--json', 'number,createdAt,mergeStateStatus,autoMergeRequest,comments']));
  const plan = planUpdates(prs);
  if (plan.update) gh(['api', '-X', 'PUT', `repos/${repo}/pulls/${plan.update}/update-branch`]);
  for (const n of plan.rebase) gh(['pr', 'comment', String(n), '--repo', repo, '--body', REBASE]);
  return `updated: ${plan.update ?? 'none'}; rebase asked: ${plan.rebase.join(', ') || 'none'}`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(updateBehind(process.env.REPO ?? 'shahvatsalofficial/archsutra-ai', { hasApp: process.env.HAS_APP === 'true' }));
}
