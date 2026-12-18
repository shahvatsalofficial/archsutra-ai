// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const html = readFileSync(path.join(ROOT, 'docs', 'index.html'), 'utf8');
const css = readFileSync(path.join(ROOT, 'docs', 'assets', 'site.css'), 'utf8');
const js = readFileSync(path.join(ROOT, 'docs', 'assets', 'site.js'), 'utf8');

test('docs home FAQ uses one list shell with animated items', () => {
  assert.match(html, /class="faq-list"/);
  assert.match(html, /class="faq-item"/);
  assert.match(html, /class="faq-chev"/);
  assert.match(html, /class="faq-panel"/);
  assert.doesNotMatch(html, /<div class="wrap faq">[\s\S]*?<details><summary>/);
  assert.match(css, /\.faq-list/);
  assert.match(js, /initFaq/);
});

test('docs home finding anatomy is responsive HTML, not a clipped SVG rail', () => {
  assert.match(html, /class="finding-anatomy"/);
  assert.match(html, /class="fa-notes"/);
  assert.match(html, /AS-SEC-005#002/);
  assert.doesNotMatch(html, /assets\/charts\/finding-anatomy\.svg/);
  assert.match(css, /\.fa-layout/);
  assert.match(js, /initFindingAnatomy/);
});
