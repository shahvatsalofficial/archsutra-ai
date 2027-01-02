// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah

import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { runAudit } from '../dist/audit.js';
import { walk } from '../dist/fsutil.js';
import { scanCicd } from '../dist/pack-cicd.js';

const BAD = `name: pr
on: pull_request_target
permissions: write-all
jobs:
  t:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          ref: \${{ github.event.pull_request.head.sha }}
      - run: echo "\${{ github.event.pull_request.title }}"
`;
const CLEAN = `name: ci
on: [push]
permissions:
  contents: read
jobs:
  t:
    runs-on: ubuntu-latest
    timeout-minutes: 5
    steps:
      - run: echo ok
`;

async function project(t, files) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'archsutra-wf-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  for (const [rel, text] of Object.entries(files)) {
    await mkdir(path.dirname(path.join(dir, rel)), { recursive: true });
    await writeFile(path.join(dir, rel), text);
  }
  return dir;
}
const ciRules = async (dir) => [...new Set((await runAudit(dir, await walk(dir))).findings.map((f) => f.rule).filter((r) => r.startsWith('AS-CI-')))].sort();

test('the built CLI fails the gate on a dangerous workflow', async (t) => {
  const dir = await project(t, { '.github/workflows/pr.yml': BAD });
  const cli = path.resolve('dist/cli.js');
  const run = spawnSync(process.execPath, [cli, 'audit', dir, '--fail-on', 'critical'], { encoding: 'utf8' });
  assert.equal(run.status, 1, run.stderr);
  const found = await ciRules(dir);
  for (const rule of ['AS-CI-001', 'AS-CI-003']) assert.ok(found.includes(rule), rule);
});

test('every rule scanCicd reports on a workflow reaches audit', async (t) => {
  const dir = await project(t, { '.github/workflows/pr.yml': BAD });
  const direct = [...new Set(scanCicd('.github/workflows/pr.yml', BAD.split('\n'), {}).map((h) => h.rule))].sort();
  assert.ok(direct.length >= 4, direct.join());
  assert.deepEqual(await ciRules(dir), direct);
});

test('a clean workflow and a devcontainer Dockerfile give no CI/CD findings', async (t) => {
  const dir = await project(t, { '.github/workflows/ci.yml': CLEAN, '.devcontainer/Dockerfile': 'FROM node:latest\n' });
  assert.deepEqual(await ciRules(dir), []);
});
