#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah
// May a Dependabot pull request merge by itself? Reads manifests as data; never runs pull request code.
// Exit 0: yes (GitHub still waits for ci-gate). Exit 1: wait for a person.
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const MANIFESTS = new Set(['package.json', 'package-lock.json']);
const KINDS = ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies'];

const names = (pkg) => new Set(KINDS.flatMap((k) => Object.keys(pkg[k] ?? {})));
const deprecated = (lock) => new Set(Object.entries(lock.packages ?? {}).filter(([, v]) => v.deprecated).map(([k, v]) => `${k}@${v.version}`));

// Workflows that release or that hold a write token never change by themselves.
const PROTECTED = /(^|\/)(release|auto-release|dependabot-automerge|dependabot-update|safety-net)\.yml$/;
const USES = /^\s*(?:-\s+)?uses:\s*([\w.-]+\/[\w./-]+)@([0-9a-f]{40})\s+#\s*(v\d+(?:\.\d+){0,2})\s*$/;
const FROM = /^FROM\s+(\S+?):(\S+?)@sha256:[0-9a-f]{64}(\s+AS\s+\S+)?\s*$/i;

const changed = (patch, sign) => patch.split('\n').filter((l) => l.startsWith(sign)).map((l) => l.slice(1));

/** Every changed line must be a pinned `uses:` of the same action, and the SHA must be what its tag names. */
function actionsOnly(patches, tagSha, no) {
  for (const { filename, patch } of patches) {
    if (!filename.startsWith('.github/workflows/') || PROTECTED.test(filename)) return no(`${filename} is never merged by itself`);
    if (!patch) return no(`${filename} has no readable diff`);
    const [before, after] = ['-', '+'].map((sign) => changed(patch, sign).map((l) => USES.exec(l)));
    if ([...before, ...after].some((m) => !m) || before.length !== after.length || !after.length) return no(`${filename} changes more than pinned uses: lines`);
    const names = (list) => list.map((m) => m[1]).sort().join();
    if (names(before) !== names(after)) return no(`${filename} adds or replaces an action`);
    for (const [, name, sha, tag] of after) {
      if (tagSha(name.split('/').slice(0, 2).join('/'), tag) !== sha) return no(`${name}@${tag} does not match its commit`);
    }
  }
  return { merge: true, reason: 'safe action update' };
}

/** A base image may get a new digest, or a new patch version of the same tag. */
function dockerOnly(patches, no) {
  for (const { filename, patch } of patches) {
    if (!/(^|\/)Dockerfile$/.test(filename)) return no(`${filename} is not a Dockerfile`);
    const [before, after] = ['-', '+'].map((sign) => changed(patch ?? '', sign).map((l) => FROM.exec(l)));
    if (!after.length || before.length !== after.length || [...before, ...after].some((m) => !m)) return no(`${filename} changes more than pinned FROM lines`);
    const line = (tag) => tag.replace(/^(\d+\.\d+)\.\d+/, '$1');
    if (after.some((m, i) => m[1] !== before[i][1] || line(m[2]) !== line(before[i][2]))) return no(`${filename} changes the image or its version line`);
  }
  return { merge: true, reason: 'safe base image update' };
}

export function decide({ ecosystem, updateType, files, basePkg, headPkg, baseLock, headLock, patches = [], tagSha }) {
  const no = (reason) => ({ merge: false, reason });
  if (!['npm_and_yarn', 'github_actions', 'docker'].includes(ecosystem)) return no(`${ecosystem} updates are merged by a person`);
  if (updateType !== 'version-update:semver-patch' && updateType !== 'version-update:semver-minor') return no(`update type ${updateType || 'unknown'} is not patch or minor`);
  if (ecosystem !== 'npm_and_yarn') {
    if (!files.length || files.length !== patches.length) return no('the changed files could not all be read');
    return ecosystem === 'docker' ? dockerOnly(patches, no) : actionsOnly(patches, tagSha, no);
  }
  if (!files.length || files.some((f) => !MANIFESTS.has(f))) return no('changes files other than package.json and package-lock.json');
  const known = names(basePkg);
  const added = [...names(headPkg)].filter((n) => !known.has(n));
  if (added.length) return no(`adds a dependency: ${added.join(', ')}`);
  const runtime = KINDS.filter((k) => k !== 'devDependencies')
    .some((k) => JSON.stringify(basePkg[k] ?? {}) !== JSON.stringify(headPkg[k] ?? {}));
  if (runtime && updateType !== 'version-update:semver-patch') return no('runtime dependencies merge by themselves for patch only');
  const old = deprecated(baseLock);
  const bad = [...deprecated(headLock)].filter((n) => !old.has(n));
  if (bad.length) return no(`brings in a deprecated package: ${bad.join(', ')}`);
  return { merge: true, reason: 'safe update' };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { REPO, PR, BASE_SHA, HEAD_SHA, ECOSYSTEM, UPDATE_TYPE } = process.env;
  const gh = (...args) => execFileSync('gh', args, { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
  const json = (file, ref) => JSON.parse(gh('api', `repos/${REPO}/contents/${file}?ref=${ref}`, '-H', 'Accept: application/vnd.github.raw+json'));
  const patches = gh('api', '--paginate', `repos/${REPO}/pulls/${PR}/files`, '--jq', '.[] | {filename, patch}')
    .split('\n').filter(Boolean).map((l) => JSON.parse(l));
  const files = patches.map((p) => p.filename);
  const npm = ECOSYSTEM === 'npm_and_yarn';
  const result = decide({
    ecosystem: ECOSYSTEM, updateType: UPDATE_TYPE, files, patches,
    tagSha: (repo, tag) => gh('api', `repos/${repo}/commits/${tag}`, '--jq', '.sha').trim(),
    basePkg: npm ? json('package.json', BASE_SHA) : {}, headPkg: npm ? json('package.json', HEAD_SHA) : {},
    baseLock: npm ? json('package-lock.json', BASE_SHA) : {}, headLock: npm ? json('package-lock.json', HEAD_SHA) : {},
  });
  console.log(result.reason);
  process.exit(result.merge ? 0 : 1);
}
