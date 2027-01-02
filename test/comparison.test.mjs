// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah
// The comparison page matches its data, every fact has a source and a date, and the wording stays plain.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync, cpSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { page, problems, unsourced, wording } from '../scripts/comparison.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => readFileSync(path.join(ROOT, file), 'utf8').replace(/\r\n/g, '\n');

test('the committed page passes, and a changed page fails', () => {
  assert.deepEqual(problems(ROOT), []);
  const dir = mkdtempSync(path.join(tmpdir(), 'archsutra-comparison-'));
  for (const file of ['data/comparison.json', 'docs/guides/comparison.md', 'docs/proof/comparison/results.json', 'README.md']) {
    mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    cpSync(path.join(ROOT, file), path.join(dir, file));
  }
  writeFileSync(path.join(dir, 'docs/guides/comparison.md'), `${read('docs/guides/comparison.md')}\nchanged\n`);
  assert.ok(problems(dir).some((p) => p.includes('differs')));
});

test('a fact without a source or a date fails', () => {
  const data = JSON.parse(read('data/comparison.json'));
  assert.deepEqual(unsourced(data), []);
  const broken = structuredClone(data);
  delete broken.tools[0].facts[0].source;
  delete broken.tools[1].facts[0].date;
  broken.tools[2].better = '';
  assert.equal(unsourced(broken).length, 3);
});

test('best and only fail, and the count column passes', () => {
  assert.deepEqual(wording('Found by both, ArchSutra alone'), []);
  assert.deepEqual(wording('the best tool'), ['uses "best"']);
  assert.deepEqual(wording('ArchSutra only'), ['uses "only"']);
});

test('where others are better is on the page, and missing results say NOT_MEASURED', () => {
  const data = JSON.parse(read('data/comparison.json'));
  const text = page(data, null);
  assert.match(text, /## Where others are better/);
  for (const tool of data.tools) assert.ok(text.includes(tool.better));
  assert.match(text, /NOT_MEASURED/);
  assert.equal(read('docs/guides/comparison.md'), page(data, JSON.parse(read('docs/proof/comparison/results.json'))));
});

test('the comparison never runs repository code', () => {
  const source = read('scripts/compare.mjs');
  assert.doesNotMatch(source, /npm (install|test|run)|pip install|make\b/);
  assert.match(read('.github/workflows/comparison.yml'), /schedule:/);
  assert.match(read('.github/workflows/comparison.yml'), /gh pr create/);
  assert.doesNotMatch(read('.github/workflows/comparison.yml'), /npm install/);
  assert.match(read('package.json'), /"dependency-cruiser": "18.9.1"/);
  assert.match(source, /--target/);
});
