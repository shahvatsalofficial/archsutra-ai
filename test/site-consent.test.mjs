// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import assert from 'node:assert/strict';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => readFileSync(path.join(ROOT, f), 'utf8');

test('docs site keeps Google tags consent-gated', () => {
  const html = read('docs/index.html');
  const privacy = read('docs/handbook/07-security-privacy-legal.md');
  const js = read('docs/assets/site.js');
  const builder = read('scripts/build-docs.mjs');

  assert.match(html, /id="consent"/, 'consent banner missing');
  assert.match(html, /We use cookies/, 'consent title missing');
  assert.match(html, /Nothing is stored or sent until you Accept/, 'consent copy missing');
  assert.doesNotMatch(html, /src="https:\/\/www\.googletagmanager\.com/, 'GTM/GA must not load before consent');
  assert.doesNotMatch(html, /id="consent"[\s\S]*GTM-K44GTC7B/, 'banner must not dump the GTM id');

  assert.match(privacy, /GTM-K44GTC7B/);
  assert.match(privacy, /G-1H89J940PF/);
  assert.match(privacy, /16573829675/);

  assert.match(js, /GTM-K44GTC7B/);
  assert.match(js, /G-1H89J940PF/);
  assert.match(js, /loadAnalytics/);
  assert.match(js, /as-docs-analytics/);
  assert.match(builder, /id="consent"/);
});
