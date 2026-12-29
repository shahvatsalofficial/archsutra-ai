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

export function decide({ ecosystem, updateType, files, basePkg, headPkg, baseLock, headLock }) {
  const no = (reason) => ({ merge: false, reason });
  if (ecosystem !== 'npm_and_yarn') return no(`${ecosystem} updates are merged by a person`);
  if (updateType !== 'version-update:semver-patch' && updateType !== 'version-update:semver-minor') return no(`update type ${updateType || 'unknown'} is not patch or minor`);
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
  const files = gh('api', '--paginate', `repos/${REPO}/pulls/${PR}/files`, '--jq', '.[].filename').split('\n').filter(Boolean);
  const result = decide({
    ecosystem: ECOSYSTEM, updateType: UPDATE_TYPE, files,
    basePkg: json('package.json', BASE_SHA), headPkg: json('package.json', HEAD_SHA),
    baseLock: json('package-lock.json', BASE_SHA), headLock: json('package-lock.json', HEAD_SHA),
  });
  console.log(result.reason);
  process.exit(result.merge ? 0 : 1);
}
