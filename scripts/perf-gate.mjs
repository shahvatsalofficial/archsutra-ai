// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah

import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const budget = JSON.parse(readFileSync(path.join(root, 'docs/proof/perf-budget.json'), 'utf8'));
const started = Date.now();
const res = spawnSync(process.execPath, [path.join(root, 'dist/cli.js'), 'audit', budget.fixture, '--offline'], {
  cwd: root,
  encoding: 'utf8',
});
const elapsed = Date.now() - started;
if (res.status !== 0 && res.status !== 1) {
  console.error(res.stderr);
  process.exit(res.status ?? 1);
}
if (elapsed > budget.maxMs) {
  console.error(`perf gate: ${elapsed}ms exceeds ${budget.maxMs}ms on ${budget.fixture}`);
  process.exit(1);
}
console.log(`perf gate: ${elapsed}ms within ${budget.maxMs}ms`);
