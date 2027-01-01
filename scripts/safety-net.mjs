#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah
//
// After-merge safety net. A merge made with the workflow token starts no push workflows, so a
// scheduled sweep looks at the tip of main:
//   no CI result        -> dispatch CI
//   green CI            -> dispatch auto-release (a bot merge starts no push workflow)
//   red, bot commit     -> stop auto-merge (open the stop issue) and open a revert pull request
//   red, human commit   -> open an issue only; a person's commit is never reverted
// Usage: node scripts/safety-net.mjs                     sweep (needs REPO)
//        node scripts/safety-net.mjs --release-check SHA exit 0 only if CI is green for SHA

import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

/** While an issue with this title prefix is open, nothing merges by itself. */
export const STOP_PREFIX = 'Auto-merge stopped:';
const BOTS = new Set(['dependabot[bot]']);
const SHA = /^[0-9a-f]{40}$/;

/** CI state of one commit from its workflow runs: none, running, green or red. */
export function ciState(runs) {
  if (!runs.length) return 'none';
  const latest = [...runs].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))[0];
  if (latest.status !== 'completed') return 'running';
  return latest.conclusion === 'success' ? 'green' : 'red';
}

export function decide({ author, runs }) {
  const state = ciState(runs);
  if (state === 'none') return 'dispatch';
  if (state !== 'red') return 'nothing';
  return BOTS.has(author) ? 'revert' : 'issue';
}

const ghCli = (args) => execFileSync('gh', args, { encoding: 'utf8' });
const gitCli = (args) => execFileSync('git', args, { encoding: 'utf8' });

const ciRuns = (repo, sha, gh) => JSON.parse(gh(['api', `repos/${repo}/actions/workflows/ci.yml/runs?head_sha=${sha}&per_page=20`])).workflow_runs;

function openIssue(title, body, gh) {
  const open = JSON.parse(gh(['issue', 'list', '--state', 'open', '--limit', '500', '--json', 'title']));
  if (!open.some((i) => i.title === title)) gh(['issue', 'create', '--title', title, '--body', body]);
}

function stopAutoMerge(gh) {
  const prs = JSON.parse(gh(['pr', 'list', '--state', 'open', '--author', 'app/dependabot', '--limit', '100', '--json', 'number,autoMergeRequest']));
  for (const pr of prs.filter((p) => p.autoMergeRequest)) gh(['pr', 'merge', String(pr.number), '--disable-auto']);
}

/** The revert goes through the normal gate. It needs an app token: the workflow token may not open pull requests. */
function revert(repo, sha, { gh, git, canOpenPr }) {
  const branch = `revert/${sha.slice(0, 8)}`;
  if (!canOpenPr) return `NOT_RUN: no app token, so no revert pull request was opened. Run: git revert ${sha}`;
  git(['switch', '-c', branch]);
  git(['-c', 'user.name=safety-net', '-c', 'user.email=safety-net@users.noreply.github.com', 'revert', '--no-edit', '--signoff', sha]);
  git(['push', 'origin', branch]);
  const url = gh(['pr', 'create', '--repo', repo, '--base', 'main', '--head', branch, '--title', `revert: ${sha.slice(0, 8)} turned main red`,
    '--body', `Commit ${sha} was merged by a bot and CI on main failed.`]).trim();
  // It merges by itself only after every required check passes.
  gh(['pr', 'merge', url, '--auto', '--squash']);
  return url;
}

export function sweep(repo, { gh = ghCli, git = gitCli, canOpenPr = false } = {}) {
  try {
    const head = JSON.parse(gh(['api', `repos/${repo}/commits/main`]));
    if (!SHA.test(head.sha)) throw new Error('no commit on main');
    const runs = ciRuns(repo, head.sha, gh);
    const action = decide({ author: head.author?.login, runs });
    if (action === 'dispatch') gh(['workflow', 'run', 'ci.yml', '--repo', repo, '--ref', 'main']);
    if (action === 'nothing' && ciState(runs) === 'green') gh(['workflow', 'run', 'auto-release.yml', '--repo', repo, '--ref', 'main']);
    if (action === 'issue' || action === 'revert') {
      const link = runs[0].html_url;
      const short = head.sha.slice(0, 8);
      if (action === 'revert') {
        const title = `${STOP_PREFIX} main is red after ${short}`;
        // The issue comes first: it is what stops the next merge, whatever happens to the revert.
        openIssue(title, `CI failed on main: ${link}\n\nClose this issue to restart auto-merge.`, gh);
        stopAutoMerge(gh);
        const result = revert(repo, head.sha, { gh, git, canOpenPr });
        console.log(result);
      } else {
        openIssue(`main is red at ${short}`, `CI failed on main: ${link}\n\nThe commit is not from a bot, so it is not reverted.`, gh);
      }
    }
    return action;
  } catch (error) {
    // Nothing is merged on an error; the stop issue makes sure of that.
    openIssue(`${STOP_PREFIX} the safety net could not read main`, `${String(error.message).slice(0, 500)}\n\nClose this issue to restart auto-merge.`, gh);
    return 'error';
  }
}

export function releaseAllowed(repo, sha, gh = ghCli) {
  return SHA.test(sha) && ciState(ciRuns(repo, sha, gh)) === 'green';
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const repo = process.env.REPO ?? 'shahvatsalofficial/archsutra-ai';
  if (process.argv[2] === '--release-check') {
    const ok = releaseAllowed(repo, process.argv[3] ?? '');
    console.log(ok ? 'release check: CI is green for this commit' : 'release check: CI is not green for this commit; no release');
    process.exit(ok ? 0 : 1);
  }
  const action = sweep(repo, { canOpenPr: process.env.CAN_OPEN_PR === 'true' });
  console.log(`safety net: ${action}`);
  process.exit(action === 'error' ? 1 : 0);
}
