#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah
//
// Release guard, auto tag and post-publish check.
//   node scripts/release.mjs guard <tag> <sha>   exit 0 only if this commit may be published
//   node scripts/release.mjs autotag <sha>       wait for CI, then tag and dispatch release.yml when <sha> raised the version
//   node scripts/release.mjs smoke <version>     install the published package and audit a fixture

import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { releaseAllowed } from './safety-net.mjs';

const SHA = /^[0-9a-f]{40}$/;
const VERSION = /^\d+\.\d+\.\d+$/;
// A large merge commit JSON (file patches) can exceed the default 1 MiB spawn buffer.
const ghCli = (args) => execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });

/** True when the merged pull request that produced <sha> had a successful ci-gate check. */
export function gateGreen(repo, sha, gh = ghCli) {
  const pulls = JSON.parse(gh(['api', `repos/${repo}/commits/${sha}/pulls`]));
  const pr = pulls.find((p) => p.merged_at && p.merge_commit_sha === sha);
  if (!pr || !SHA.test(pr.head?.sha ?? '')) return false;
  const { check_runs: runs } = JSON.parse(gh(['api', `repos/${repo}/commits/${pr.head.sha}/check-runs?check_name=ci-gate&filter=latest`]));
  return runs.length > 0 && runs.every((r) => r.conclusion === 'success');
}

/** Reasons not to publish. An empty list means publish. */
export function guard({ repo, tag, sha, version }, gh = ghCli) {
  if (!VERSION.test(version)) return [`package.json version ${version} is not digits and dots`];
  if (!SHA.test(sha)) return ['not a commit id'];
  const problems = [];
  if (tag !== `v${version}`) problems.push(`tag ${tag} differs from package.json ${version}`);
  const { status } = JSON.parse(gh(['api', `repos/${repo}/compare/${sha}...main`]));
  if (status !== 'ahead' && status !== 'identical') problems.push('the tag commit is not on main');
  if (!releaseAllowed(repo, sha, gh)) problems.push('CI is not green for the tag commit');
  if (!gateGreen(repo, sha, gh)) problems.push('no green ci-gate for the tag commit');
  return problems;
}

/** A missing file or tag answers 404; every other error is a real failure. */
function read(gh, endpoint) {
  try {
    return JSON.parse(gh(['api', endpoint]));
  } catch (error) {
    if (String(error.stderr ?? error.message).includes('HTTP 404')) return null;
    throw error;
  }
}

const versionAt = (repo, ref, gh) => {
  const file = read(gh, `repos/${repo}/contents/package.json?ref=${ref}`);
  return file ? String(JSON.parse(Buffer.from(file.content, 'base64').toString('utf8')).version) : '';
};

const newer = (a, b) => {
  const [x, y] = [a, b].map((v) => v.split('.').map(Number));
  const i = x.findIndex((n, k) => n !== y[k]);
  return i >= 0 && x[i] > y[i];
};

const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const stillWaiting = (message) => /CI is not green|no green ci-gate/.test(message);

/** Tag <sha> and start the release, only when this commit raised the version. Safe to run twice. */
export function autotag({ repo, sha }, gh = ghCli) {
  if (!SHA.test(sha)) throw new Error('not a commit id');
  const commit = JSON.parse(gh(['api', `repos/${repo}/commits/${sha}`, '--jq', '{parents: [.parents[] | {sha: .sha}]}']));
  const parent = commit.parents[0]?.sha;
  const version = versionAt(repo, sha, gh);
  const before = parent ? versionAt(repo, parent, gh) : '';
  if (!VERSION.test(version) || !VERSION.test(before) || !newer(version, before)) return 'no version raise';
  const tag = `v${version}`;
  if (read(gh, `repos/${repo}/git/ref/tags/${tag}`)) return `${tag} already exists`;
  const problems = guard({ repo, tag, sha, version }, gh);
  if (problems.length) throw new Error(`not tagging ${tag}: ${problems.join('; ')}`);
  gh(['api', `repos/${repo}/git/refs`, '-f', `ref=refs/tags/${tag}`, '-f', `sha=${sha}`]);
  gh(['workflow', 'run', 'release.yml', '--repo', repo, '--ref', tag]);
  return `tagged ${tag}`;
}

/** Same as autotag, but a push can start before CI and ci-gate finish. Retries only those two waits. */
export function autotagWhenReady({ repo, sha, tries = 60, pauseMs = 20000, pause = sleep } = {}, gh = ghCli) {
  let last;
  for (let n = 0; n < tries; n += 1) {
    try {
      return autotag({ repo, sha }, gh);
    } catch (error) {
      last = error;
      if (!stillWaiting(String(error.message)) || n === tries - 1) throw error;
      pause(pauseMs);
    }
  }
  throw last;
}

const npmCli = (args, cwd) =>
  execFileSync(process.platform === 'win32' ? 'cmd' : 'npm', process.platform === 'win32' ? ['/c', 'npm', ...args] : args, { cwd, encoding: 'utf8' });

/** Install the published version and run an audit of a tiny project. Returns '' or the failure. */
export function smoke(version, npm = npmCli) {
  if (!VERSION.test(version)) return 'version is not digits and dots';
  const dir = mkdtempSync(path.join(tmpdir(), 'archsutra-smoke-'));
  try {
    mkdirSync(path.join(dir, 'fixture'));
    writeFileSync(path.join(dir, 'fixture', 'README.md'), '# fixture\n');
    writeFileSync(path.join(dir, 'package.json'), '{"name":"smoke","version":"1.0.0"}\n');
    npm(['install', '--ignore-scripts', '--no-audit', '--no-fund', `archsutra-ai@${version}`], dir);
    const got = npm(['exec', '--no', '--', 'archsutra-ai', 'version'], dir);
    if (!got.includes(version)) return `installed package reports ${got.trim()}`;
    npm(['exec', '--no', '--', 'archsutra-ai', 'audit', 'fixture', '--offline'], dir);
    return '';
  } catch (error) {
    return String(error.message).slice(0, 500);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [command, first, second] = process.argv.slice(2);
  const repo = process.env.REPO ?? 'shahvatsalofficial/archsutra-ai';
  if (command === 'guard') {
    const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
    const problems = guard({ repo, tag: first ?? '', sha: second ?? '', version });
    for (const p of problems) console.error(`release guard: ${p}`);
    if (!problems.length) console.log(`release guard: ${first} may be published`);
    process.exit(problems.length ? 1 : 0);
  } else if (command === 'autotag') {
    console.log(`auto release: ${autotagWhenReady({ repo, sha: first ?? '' })}`);
  } else if (command === 'smoke') {
    const failure = smoke(first ?? '');
    console.log(failure ? `smoke: ${failure}` : `smoke: archsutra-ai@${first} installs and audits`);
    process.exit(failure ? 1 : 0);
  } else {
    console.error('usage: release.mjs guard <tag> <sha> | autotag <sha> | smoke <version>');
    process.exit(2);
  }
}
