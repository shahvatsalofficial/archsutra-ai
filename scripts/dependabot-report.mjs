#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah
// Flags Dependabot pull requests that are stuck, once each, and keeps one weekly summary issue.
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const LABEL = 'needs-human';
const TITLE = 'Dependabot weekly summary';

const FIRST_TITLE = 'First automatic Dependabot npm merge';
const isFailed = (c) => c.conclusion === 'FAILURE' || c.conclusion === 'TIMED_OUT';

/** Why this pull request needs a person, or null. Being behind main is not a reason: the update job handles it. */
export function stuck(pr, { hasApp = false } = {}) {
  if (pr.labels.some((l) => l.name === LABEL)) return null;
  const failed = (pr.statusCheckRollup ?? []).find(isFailed);
  if (failed) return `The check "${failed.name}" failed: ${failed.detailsUrl}\n\nThis will not merge by itself. A person can fix, merge or close it.`;
  if (pr.mergeStateStatus === 'DIRTY' && !hasApp) return 'This branch conflicts with main. Comment `@dependabot rebase`.';
  return null;
}

/** A labelled pull request that is green again loses the label. */
export function healed(pr) {
  const checks = pr.statusCheckRollup ?? [];
  return pr.labels.some((l) => l.name === LABEL) && pr.mergeStateStatus !== 'DIRTY' && checks.length > 0
    && checks.every((c) => ['SUCCESS', 'SKIPPED', 'NEUTRAL'].includes(c.conclusion));
}

/** The record of the first merged npm update: its number and check results. */
export function firstNpmMerge(merged) {
  const npm = merged
    .filter((p) => p.files.some((f) => f.path === 'package.json'))
    .sort((a, b) => a.mergedAt.localeCompare(b.mergedAt))[0];
  if (!npm) return null;
  const checks = (npm.statusCheckRollup ?? []).map((c) => `- ${c.name}: ${c.conclusion}`).join('\n');
  return { title: FIRST_TITLE, body: `Pull request #${npm.number} merged ${npm.mergedAt}.\n\n${checks}` };
}

export function summary(open, merged) {
  const rows = (list) => (list.length ? list.map((p) => `- #${p.number} ${p.title}`).join('\n') : '- none');
  return `## Merged in the last 7 days\n\n${rows(merged)}\n\n## Waiting\n\n${rows(open)}\n`;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const repo = process.env.REPO;
  const gh = (...args) => execFileSync('gh', [...args, '--repo', repo], { encoding: 'utf8' });
  const open = JSON.parse(gh('pr', 'list', '--author', 'app/dependabot', '--state', 'open', '--json', 'number,title,labels,statusCheckRollup,mergeStateStatus'));
  const hasApp = process.env.HAS_APP === 'true';
  for (const pr of open) {
    if (healed(pr)) gh('pr', 'edit', String(pr.number), '--remove-label', LABEL);
    const why = stuck(pr, { hasApp });
    if (!why) continue;
    gh('pr', 'edit', String(pr.number), '--add-label', LABEL);
    gh('pr', 'comment', String(pr.number), '--body', why);
  }
  const record = firstNpmMerge(JSON.parse(gh('pr', 'list', '--author', 'app/dependabot', '--state', 'merged', '--limit', '100', '--json', 'number,mergedAt,files,statusCheckRollup')));
  const recorded = JSON.parse(gh('issue', 'list', '--state', 'all', '--search', `"${FIRST_TITLE}" in:title`, '--json', 'title'));
  if (record && !recorded.some((i) => i.title === record.title)) gh('issue', 'create', '--title', record.title, '--body', record.body);
  if (process.env.SUMMARY === 'true') {
    const since = new Date(Date.now() - 7 * 86_400_000).toISOString().slice(0, 10);
    const merged = JSON.parse(gh('pr', 'list', '--author', 'app/dependabot', '--state', 'merged', '--search', `merged:>=${since}`, '--json', 'number,title'));
    const issue = JSON.parse(gh('issue', 'list', '--state', 'open', '--search', `"${TITLE}" in:title`, '--json', 'number,title')).find((i) => i.title === TITLE);
    const body = summary(open, merged);
    if (issue) gh('issue', 'edit', String(issue.number), '--body', body);
    else gh('issue', 'create', '--title', TITLE, '--body', body);
  }
}
