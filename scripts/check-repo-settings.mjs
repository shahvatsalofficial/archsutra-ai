#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah
// Compare the live repository settings with .github/rulesets/. Exit 0 same, 1 different, 2 something NOT_RUN
// (usually: the token cannot read admin settings).
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.github', 'rulesets');
export const load = (file) => JSON.parse(readFileSync(path.join(DIR, file), 'utf8'));
const key = (v) => String(v?.type ?? v?.context ?? v?.actor_type ?? JSON.stringify(v));

/** Differences between what is committed and what is live. Keys only GitHub adds are ignored. */
export function diff(want, live, at = '') {
  if (Array.isArray(want)) {
    if (!Array.isArray(live)) return [`${at}: missing`];
    if (want.length !== live.length) return [`${at}: want ${want.length} entries, live has ${live.length}`];
    return want.flatMap((w) => diff(w, live.find((l) => key(l) === key(w)), `${at}[${key(w)}]`));
  }
  if (want && typeof want === 'object') {
    if (!live || typeof live !== 'object') return [`${at}: missing`];
    return Object.entries(want).flatMap(([k, v]) => diff(v, live[k], at ? `${at}.${k}` : k));
  }
  return want === live ? [] : [`${at}: want ${JSON.stringify(want)}, live ${JSON.stringify(live)}`];
}

export function api(repo, endpoint, method = 'GET', body) {
  const args = ['api', '-X', method, `repos/${repo}/${endpoint}`];
  if (body) args.push('--input', '-');
  const out = execFileSync('gh', args, { encoding: 'utf8', input: body ? JSON.stringify(body) : undefined, stdio: ['pipe', 'pipe', 'pipe'] });
  return out.trim() ? JSON.parse(out) : {};
}

export function liveRuleset(repo, name) {
  const found = api(repo, 'rulesets').find((r) => r.name === name);
  return found ? api(repo, `rulesets/${found.id}`) : null;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const repo = process.env.REPO ?? 'shahvatsalofficial/archsutra-ai';
  const problems = [];
  const notRun = [];
  for (const file of ['main.json', 'tags.json']) {
    const want = load(file);
    try {
      const live = liveRuleset(repo, want.name);
      if (!live) { problems.push(`${file}: ruleset "${want.name}" does not exist`); continue; }
      if (live.bypass_actors === undefined) { notRun.push(`${file} bypass_actors`); delete want.bypass_actors; }
      problems.push(...diff(want, live).map((d) => `${file} ${d}`));
    } catch (error) {
      notRun.push(`${file}: ${String(error.stderr ?? error.message).trim()}`);
    }
  }
  for (const [endpoint, want] of Object.entries(load('settings.json'))) {
    try {
      problems.push(...diff(want, api(repo, endpoint)).map((d) => `${endpoint} ${d}`));
    } catch (error) {
      notRun.push(`${endpoint}: ${String(error.stderr ?? error.message).trim()}`);
    }
  }
  for (const p of problems) console.error(`DIFFERENT: ${p}`);
  for (const n of notRun) console.log(`NOT_RUN: ${n}`);
  if (!problems.length && !notRun.length) console.log('Live settings match .github/rulesets/.');
  process.exit(problems.length ? 1 : notRun.length ? 2 : 0);
}
