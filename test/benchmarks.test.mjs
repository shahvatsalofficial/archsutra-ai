// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah
// The Benchmarks page equals its data, says what is not measured, and accuracy floors block.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { inputs, page, stale, wilson } from '../scripts/build-benchmarks.mjs';
import { belowFloor } from '../scripts/check-accuracy.mjs';
import { evaluate } from '../scripts/eval.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => readFileSync(path.join(ROOT, file), 'utf8').replace(/\r\n/g, '\n');

test('the committed page and results are exactly what the data gives', async () => {
  const evaluation = await evaluate();
  assert.deepEqual(JSON.parse(read('docs/proof/eval-results.json')), evaluation);
  assert.equal(read('docs/proof/benchmarks.md'), page(inputs(evaluation)));
});

test('every number follows its data file', async () => {
  const data = inputs(await evaluate());
  const changed = structuredClone(data);
  changed.speed.rows[0].ms = 424242;
  changed.batches[0].overall.precision = 0.07;
  assert.match(page(changed), /424242/);
  assert.match(page(changed), /\| 7% \|/);
  assert.notEqual(page(changed), page(data));
  const empty = page({ ...data, speed: null, retention: null, batches: [null], evaluation: null });
  assert.ok((empty.match(/NOT_MEASURED/g) ?? []).length >= 6);
  assert.match(page(data), /not\*\* real-world recall/);
});

test('floors block, and a missing result is not a pass', () => {
  const floors = JSON.parse(read('docs/proof/accuracy-floors.json'));
  assert.deepEqual(belowFloor({ precision: 1, recall: 1 }, floors), []);
  assert.match(belowFloor({ precision: 0.9, recall: 1 }, floors)[0], /precision/);
  assert.match(belowFloor({ precision: 1, recall: 0.9 }, floors)[0], /recall/);
  assert.match(belowFloor(undefined, floors)[0], /NOT_RUN/);
});

test('staleness and intervals', () => {
  assert.equal(stale({ version: '1.0.0', speed: { version: '1.0.0' } }), '');
  assert.match(stale({ version: '1.1.0', speed: { version: '1.0.0' } }), /measured on 1\.0\.0/);
  assert.match(stale({ version: '1.0.0', speed: null }), /no data/);
  const [low, high] = wilson(20, 21);
  assert.ok(low > 0.77 && low < 0.78 && high > 0.99);
  assert.equal(wilson(0, 0), null);
});

test('the release refreshes speed, and staleness is checked on a schedule only', () => {
  const release = read('.github/workflows/release.yml');
  assert.match(release, /node scripts\/bench\.mjs/);
  assert.match(release, /NOT_RUN: no GitHub App/);
  const freshness = read('.github/workflows/benchmarks-stale.yml');
  assert.match(freshness, /build-benchmarks\.mjs --stale/);
  assert.doesNotMatch(freshness, /pull_request:/);
});
