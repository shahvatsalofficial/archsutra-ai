#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah
//
// Write docs/seo/repo-metadata.json to the GitHub repository, or compare it with the live values.
//   node scripts/apply-repo-metadata.mjs           write (needs a token with repository administration)
//   node scripts/apply-repo-metadata.mjs --check   report differences only; never fails on a difference

import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const ghCli = (args) => execFileSync('gh', args, { encoding: 'utf8' });

export function invalid(meta) {
  const out = [];
  const about = String(meta.about ?? '');
  const phrase = String(meta.phrase ?? '').toLowerCase();
  if (!about || about.length > 350) out.push('about must be 1 to 350 characters');
  if (!phrase || !about.toLowerCase().includes(phrase)) out.push('about must contain the main phrase');
  if (!/\boffline\b/i.test(about)) out.push('about must contain the word offline');
  if (!/^https:\/\/[a-z0-9.-]+\.github\.io\//.test(meta.homepage ?? '')) out.push('homepage must be the Pages URL');
  const topics = Array.isArray(meta.topics) ? meta.topics : [];
  if (topics.length < 10 || topics.length > 20 || new Set(topics).size !== topics.length) out.push('topics must be 10 to 20 different values');
  if (!topics.every((t) => /^[a-z0-9][a-z0-9-]{0,49}$/.test(t))) out.push('a topic is not a valid GitHub topic');
  return out;
}

export function apply(repo, meta, gh = ghCli) {
  const problems = invalid(meta);
  if (problems.length) throw new Error(problems.join('; '));
  gh(['api', '-X', 'PATCH', `repos/${repo}`, '-f', `description=${meta.about}`, '-f', `homepage=${meta.homepage}`]);
  gh(['api', '-X', 'PUT', `repos/${repo}/topics`, ...meta.topics.flatMap((t) => ['-f', `names[]=${t}`])]);
}

export function report(repo, meta, gh = ghCli) {
  try {
    const live = JSON.parse(gh(['api', `repos/${repo}`]));
    const out = [];
    if (live.description !== meta.about) out.push('differs: about');
    if (live.homepage !== meta.homepage) out.push('differs: homepage');
    if ([...(live.topics ?? [])].sort().join() !== [...meta.topics].sort().join()) out.push('differs: topics');
    const profile = JSON.parse(gh(['api', `repos/${repo}/community/profile`]));
    return [...(out.length ? out : ['about, homepage and topics match']), `community profile score: ${profile.health_percentage}`];
  } catch (error) {
    return [`NOT_RUN: ${String(error.message).split('\n')[0]}`];
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const repo = process.env.REPO ?? 'shahvatsalofficial/archsutra-ai';
  const meta = JSON.parse(readFileSync(new URL('../docs/seo/repo-metadata.json', import.meta.url), 'utf8'));
  if (process.argv.includes('--check')) {
    const lines = report(repo, meta);
    console.log(lines.join('\n'));
    if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## Repository metadata\n\n${lines.map((l) => `- ${l}`).join('\n')}\n`);
  } else {
    apply(repo, meta);
    console.log('about, homepage and topics written');
  }
}
