// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { decide } from '../scripts/automerge-policy.mjs';

const oldSha = 'a'.repeat(40);
const newSha = 'b'.repeat(40);
const uses = (name, sha, tag) => `      - uses: ${name}@${sha} # ${tag}`;
const bump = (from, to) => `@@ -1 +1 @@\n-${from}\n+${to}`;
const good = bump(uses('actions/checkout', oldSha, 'v7.0.0'), uses('actions/checkout', newSha, 'v7.0.1'));

function actions(patch, { filename = '.github/workflows/ci.yml', updateType = 'version-update:semver-patch', sha = newSha } = {}) {
  return decide({ ecosystem: 'github_actions', updateType, files: [filename], patches: [{ filename, patch }], tagSha: () => sha });
}

test('actions: a pinned patch or minor bump merges', () => {
  assert.equal(actions(good).merge, true);
  assert.equal(actions(good, { updateType: 'version-update:semver-minor' }).merge, true);
});

test('actions: everything else waits', () => {
  const refused = {
    major: actions(good, { updateType: 'version-update:semver-major' }),
    unknownType: actions(good, { updateType: '' }),
    tagMismatch: actions(good, { sha: oldSha }),
    release: actions(good, { filename: '.github/workflows/release.yml' }),
    autoRelease: actions(good, { filename: '.github/workflows/auto-release.yml' }),
    automerge: actions(good, { filename: '.github/workflows/dependabot-automerge.yml' }),
    ruleset: actions(good, { filename: '.github/rulesets/main.json' }),
    newAction: actions(`${good}\n+${uses('evil/action', newSha, 'v1')}`),
    replaced: actions(bump(uses('actions/checkout', oldSha, 'v7.0.0'), uses('evil/checkout', newSha, 'v7.0.1'))),
    unpinned: actions(bump(uses('actions/checkout', oldSha, 'v7.0.0'), '      - uses: actions/checkout@v7')),
    permissions: actions(`${good}\n-      contents: read\n+      contents: write`),
    run: actions(`${good}\n+      - run: curl x`),
    trigger: actions(`${good}\n+  pull_request_target:`),
    secrets: actions(`${good}\n+    secrets: inherit`),
    noDiff: actions(''),
  };
  for (const [name, result] of Object.entries(refused)) assert.equal(result.merge, false, name);
});

const from = (image, tag, digest) => `FROM ${image}:${tag}@sha256:${digest.repeat(64)}`;
const docker = (before, after, filename = 'Dockerfile') =>
  decide({ ecosystem: 'docker', updateType: 'version-update:semver-patch', files: [filename], patches: [{ filename, patch: bump(before, after) }] }).merge;

test('docker: digest and patch merge; image, version line or other lines do not', () => {
  assert.equal(docker(from('node', '22-alpine', 'a'), from('node', '22-alpine', 'b')), true);
  assert.equal(docker(from('node', '22.1.0-alpine', 'a'), from('node', '22.1.1-alpine', 'b')), true);
  assert.equal(docker(from('node', '22-alpine', 'a'), from('node', '24-alpine', 'b')), false);
  assert.equal(docker(from('node', '22-alpine', 'a'), from('evil/node', '22-alpine', 'b')), false);
  assert.equal(docker('RUN true', 'RUN curl x'), false);
  assert.equal(docker(from('node', '22', 'a'), from('node', '22', 'b'), 'compose.yml'), false);
});

test('without the app the job changes nothing and says NOT_RUN', () => {
  const workflow = readFileSync('.github/workflows/dependabot-automerge.yml', 'utf8');
  assert.match(workflow, /\[ "\$ECOSYSTEM" != npm_and_yarn \] && \[ -z "\$APP_TOKEN" \]; then\s*echo "NOT_RUN[^\n]*\n\s*exit 0/);
});
