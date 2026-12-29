#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah
// Flags Dependabot pull requests that are stuck, once each, and keeps one weekly summary issue.
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const LABEL = 'needs-human';
const TITLE = 'Dependabot weekly summary';

/** Why this pull request needs a person, or null. */
export function stuck(pr) {
  if (pr.labels.some((l) => l.name === LABEL)) return null;
  const failed = (pr.statusCheckRollup ?? []).find((c) => c.conclusion === 'FAILURE' || c.conclusion === 'TIMED_OUT');
  if (failed) return `The check "${failed.name}" failed: ${failed.detailsUrl}\n\nThis will not merge by itself. A person can fix, merge or close it.`;
  if (pr.mergeStateStatus === 'BEHIND') return 'This branch is behind main, so it cannot merge yet. Comment `@dependabot rebase` or press "Update branch".';
  if (pr.mergeStateStatus === 'DIRTY') return 'This branch conflicts with main. Comment `@dependabot rebase`.';
  return null;
}

export function summary(open, merged) {
  const rows = (list) => (list.length ? list.map((p) => `- #${p.number} ${p.title}`).join('\n') : '- none');
  return `## Merged in the last 7 days\n\n${rows(merged)}\n\n## Waiting\n\n${rows(open)}\n`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const repo = process.env.REPO;
  const gh = (...args) => execFileSync('gh', [...args, '--repo', repo], { encoding: 'utf8' });
  const open = JSON.parse(gh('pr', 'list', '--author', 'app/dependabot', '--state', 'open', '--json', 'number,title,labels,statusCheckRollup,mergeStateStatus'));
  for (const pr of open) {
    const why = stuck(pr);
    if (!why) continue;
    gh('pr', 'edit', String(pr.number), '--add-label', LABEL);
    gh('pr', 'comment', String(pr.number), '--body', why);
  }
  if (process.argv.includes('--summary')) {
    const since = new Date(Date.now() - 7 * 86_400_000).toISOString().slice(0, 10);
    const merged = JSON.parse(gh('pr', 'list', '--author', 'app/dependabot', '--state', 'merged', '--search', `merged:>=${since}`, '--json', 'number,title'));
    const issue = JSON.parse(gh('issue', 'list', '--state', 'open', '--search', `"${TITLE}" in:title`, '--json', 'number,title')).find((i) => i.title === TITLE);
    const body = summary(open, merged);
    if (issue) gh('issue', 'edit', String(issue.number), '--body', body);
    else gh('issue', 'create', '--title', TITLE, '--body', body);
  }
}
