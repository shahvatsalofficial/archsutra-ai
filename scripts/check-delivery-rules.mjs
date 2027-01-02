#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah
//
// Delivery rules, checked offline from files in the repository: no macOS job, no human gate,
// vatsalshah-ai requested on every change, no live check and at most 10 minutes per required job.
// Usage: node scripts/check-delivery-rules.mjs [root]

import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parse, stringify } from 'yaml';
import { checkNames } from './check-gate-list.mjs';

const GATE_JOBS = new Set(['ci-gate', 'package-contents']);
const MAX_MINUTES = 10;
/** Lighthouse, link-check actions, and our own checkers or curl pointed at a live address. */
const LIVE = /lighthouse|\blhci\b|lychee|linkinator|link-check|(curl|wget|check-links|check-a11y|check:links|check:a11y)\b[^\n]*https?:\/\/(?!127\.0\.0\.1|localhost)/i;

const strings = (value) => (typeof value === 'string' ? [value] : value && typeof value === 'object' ? Object.values(value).flatMap(strings) : []);

/** Jobs of one workflow that the required gate waits for. */
function gateJobs(doc, listed) {
  return Object.entries(doc.jobs).filter(([id, job]) => {
    if (GATE_JOBS.has(id)) return true;
    const names = checkNames(stringify({ on: doc.on, jobs: { [id]: job } }));
    return names.some((n) => listed.some((l) => (n.endsWith(' / *') ? l.startsWith(n.slice(0, -1)) : l === n)));
  });
}

export function problems(root) {
  const text = (...file) => readFileSync(path.join(root, ...file), 'utf8');
  const out = [];
  const listed = JSON.parse(text('.github', 'rulesets', 'ci-gate-checks.json'));

  const owners = text('.github', 'CODEOWNERS').split(/\r?\n/).find((l) => /^\*\s/.test(l));
  if (!owners?.split(/\s+/).includes('@vatsalshah-ai')) out.push('CODEOWNERS: the * line does not list @vatsalshah-ai');

  const { rules } = JSON.parse(text('.github', 'rulesets', 'main.json'));
  for (const rule of rules.filter((r) => r.type === 'pull_request')) {
    const p = rule.parameters;
    if (p.required_approving_review_count > 0 || p.required_reviewers?.length) out.push('ruleset: required approvals are above 0');
    if (p.require_code_owner_review) out.push('ruleset: code owner review is required');
    if (p.required_review_thread_resolution) out.push('ruleset: conversation resolution is required');
  }

  const files = readdirSync(path.join(root, '.github', 'workflows')).filter((f) => /\.ya?ml$/.test(f));
  if (!files.length) throw new Error('no workflow files');
  for (const file of files) {
    const doc = parse(text('.github', 'workflows', file));
    for (const [id, job] of Object.entries(doc.jobs)) {
      if (strings([job['runs-on'], job.strategy?.matrix]).some((s) => /^macos/i.test(s))) out.push(`${file} ${id}: uses a macOS runner`);
    }
    for (const [id, job] of gateJobs(doc, listed)) {
      if (job.environment) out.push(`${file} ${id}: a required job uses a deployment environment`);
      if ((job.steps ?? []).some((s) => LIVE.test(`${s.uses ?? ''}\n${s.run ?? ''}`))) out.push(`${file} ${id}: a required job runs Lighthouse or a live URL check`);
      const minutes = job['timeout-minutes'];
      if (!job.uses && !(Number.isInteger(minutes) && minutes <= MAX_MINUTES)) out.push(`${file} ${id}: needs timeout-minutes of ${MAX_MINUTES} or less`);
    }
  }
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = process.argv[2] ?? path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
  let found;
  try {
    found = problems(root);
  } catch (error) {
    console.error(`NOT_RUN: delivery rules could not be checked: ${error.message}`);
    process.exit(1);
  }
  for (const p of found) console.error(p);
  if (!found.length) console.log('delivery rules hold');
  process.exit(found.length ? 1 : 0);
}
