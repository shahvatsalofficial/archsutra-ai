// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah
// FAQ answers stay inside the word limit, keep a date, and use numbers from data files.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { problems } from '../scripts/check-aeo.mjs';
import { loadFaq, words } from '../scripts/faq.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

test('the committed FAQ passes the check', () => {
  assert.deepEqual(problems(ROOT), []);
  const faq = loadFaq(ROOT);
  assert.ok(faq.entries.length >= 15 && faq.entries.length <= 30);
  for (const entry of faq.entries) assert.ok(words(entry.answer) >= 40 && words(entry.answer) <= 60, entry.id);
});

test('a long answer, a missing date, and an unknown number fail', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'archsutra-aeo-'));
  for (const file of ['data/faq.json', 'data/facts.json', 'data/comparison.json', 'package.json', 'README.md', 'docs/llms-full.txt', 'docs/index.html', 'docs/proof/benchmarks.json', 'docs/proof/comparison/results.json', 'docs/proof/eval-results.json', 'docs/proof/realworld/summary.json', 'docs/proof/realworld/summary-holdout.json', 'docs/proof/realworld/summary-holdout2.json']) {
    cpSync(path.join(ROOT, file), path.join(dir, file), { recursive: false });
  }
  cpSync(path.join(ROOT, 'docs/questions'), path.join(dir, 'docs/questions'), { recursive: true });
  const faq = JSON.parse(readFileSync(path.join(dir, 'data/faq.json'), 'utf8'));
  faq.entries[0].answer = `${faq.entries[0].answer} ${'word '.repeat(20)}`;
  delete faq.entries[1].date;
  faq.entries[2].answer = faq.entries[2].answer.replace('default', 'default 424242');
  writeFileSync(path.join(dir, 'data/faq.json'), JSON.stringify(faq));
  const found = problems(dir);
  assert.ok(found.some((p) => p.includes('words')));
  assert.ok(found.some((p) => p.includes('missing date')));
  assert.ok(found.some((p) => p.includes('424242')));
});
