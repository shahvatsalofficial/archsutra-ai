#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah
/**
 * TypeScript 7 removed parseConfigFileTextToJson. Stryker 9 still calls it when not inPlace.
 * This run uses inPlace on gitignored dist/ files, then rebuilds dist afterward.
 */
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const npx = process.platform === 'win32' ? 'npx.cmd' : 'npx';
const res = spawnSync(npx, ['stryker', 'run'], {
  cwd: root,
  stdio: 'inherit',
  shell: process.platform === 'win32',
});
const rebuild = spawnSync(npx, ['tsc', '-p', 'tsconfig.json'], {
  cwd: root,
  stdio: 'inherit',
  shell: process.platform === 'win32',
});
process.exit(res.status ?? 1);
