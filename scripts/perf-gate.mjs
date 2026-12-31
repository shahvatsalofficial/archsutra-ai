// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah
//
// Speed is report only: shared runners are too noisy to block a change on wall time.
// The script still fails when the audit itself crashes.
// Usage: node scripts/perf-gate.mjs [budget.json] [cli.js]

import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const budget = JSON.parse(readFileSync(path.resolve(root, process.argv[2] ?? 'docs/proof/perf-budget.json'), 'utf8'));
const cli = path.resolve(root, process.argv[3] ?? 'dist/cli.js');
const started = Date.now();
const res = spawnSync(process.execPath, [cli, 'audit', budget.fixture, '--offline'], {
  cwd: root,
  encoding: 'utf8',
  maxBuffer: 64 * 1024 * 1024,
});
const elapsed = Date.now() - started;
// Exit 1 means "findings" only when a report was printed; a Node crash also exits 1, with no report.
if (!(res.status === 0 || (res.status === 1 && res.stdout.trim()))) {
  console.error(res.stderr || res.error?.message);
  console.error(`perf gate: the audit crashed on ${budget.fixture}`);
  process.exit(1);
}
const verdict = elapsed > budget.maxMs ? 'SLOW (report only), over' : 'within';
console.log(`perf gate: ${elapsed}ms ${verdict} ${budget.maxMs}ms on ${budget.fixture}`);
