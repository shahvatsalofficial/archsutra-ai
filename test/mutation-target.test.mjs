// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah

import test from 'node:test';
import assert from 'node:assert/strict';
import { redact, excerpt, detectSecrets } from '../dist/redact.js';
import {
  isVendoredPath,
  isMinified,
  looksThirdParty,
  isDataLike,
  plausibleSecretValue,
  TEST_PATH,
} from '../dist/heuristics.js';

const AWS = ['AKIA', 'ABCDEFGHIJKLMNOP'].join('');
const SECRET = ['Super', 'Secret', 'Value', '9'].join('');
const DB_PASS = ['hunter', '2', 'pass'].join('');
const DB_PASS_OK = ['Super', 'Secret', '99'].join('');

test('mutation target: redact hides an access key and keeps surrounding text', () => {
  const out = redact(`before ${AWS} after`);
  assert.equal(out.includes(AWS), false);
  assert.match(out, /before/);
  assert.match(out, /after/);
});

test('mutation target: detectSecrets names the aws access key kind', () => {
  const hits = detectSecrets(`const k = "${AWS}";`);
  assert.equal(hits.some((h) => h.kind === 'aws-access-key'), true);
});

test('mutation target: excerpt never returns the raw key or a CSI escape', () => {
  assert.equal(excerpt(`token ${AWS}`).includes(AWS), false);
  assert.equal(excerpt('eval(\u001b[31mx)').includes('\u001b'), false);
});

test('mutation target: vendored and test paths stay classified', () => {
  assert.equal(isVendoredPath('vendor/lib/a.js'), true);
  assert.equal(isVendoredPath('src/app.ts'), false);
  assert.equal(TEST_PATH.test('src/app.test.ts'), true);
  assert.equal(TEST_PATH.test('src/app.ts'), false);
});

test('mutation target: minified, third-party and data-like heuristics', () => {
  assert.equal(isMinified(['a'.repeat(1600), 'b'.repeat(1600)]), true);
  assert.equal(isMinified(['short', 'lines']), false);
  const head = Array.from({ length: 25 }, () => 'Copyright (c) Example. MIT License. Version: 1.2.3');
  const body = Array.from({ length: 400 }, () => 'const x = 1;');
  assert.equal(looksThirdParty([...head, ...body]), true);
  const data = Array.from({ length: 250 }, () => '"k": "v",');
  assert.equal(isDataLike(data), true);
});

test('mutation target: dummy credential values are not plausible secrets', () => {
  assert.equal(plausibleSecretValue('password'), false);
  assert.equal(plausibleSecretValue('changeme'), false);
  assert.equal(plausibleSecretValue('short'), false);
  assert.equal(plausibleSecretValue('${SECRET}'), false);
  assert.equal(plausibleSecretValue('keyword.operator.class'), false);
  assert.equal(plausibleSecretValue('aB3dE5fG7hI9jK1lM3nO5pQ7'), true);
  assert.equal(plausibleSecretValue('abcdEFGH'), true);
  assert.equal(plausibleSecretValue('abcdefghijkl'), true);
  assert.equal(plausibleSecretValue('abcdefghijk'), false);
});

test('mutation target: redact masks credential assignments and connection strings', () => {
  const cred = redact(`password = '${SECRET}'`);
  assert.equal(cred.includes(SECRET), false);
  assert.match(cred, /\[REDACTED\]/);
  const conn = redact(`postgres://user:${DB_PASS}@localhost/db`);
  assert.equal(conn.includes(DB_PASS), false);
  assert.match(conn, /\[REDACTED\]/);
});

test('mutation target: detectSecrets finds assignments and connection strings, skips placeholders', () => {
  assert.equal(detectSecrets(`password = '${SECRET}'`).some((h) => h.kind === 'credential-assignment'), true);
  assert.equal(detectSecrets(`password = 'examplevalue99'`).some((h) => h.kind === 'credential-assignment'), false);
  assert.equal(detectSecrets(`postgres://user:${DB_PASS_OK}@localhost/db`).some((h) => h.kind === 'connection-string'), true);
  assert.equal(detectSecrets('postgres://user:examplepass99@localhost/db').some((h) => h.kind === 'connection-string'), false);
});

test('mutation target: excerpt truncates long lines', () => {
  const long = `prefix ${AWS} ${'x'.repeat(400)}`;
  const out = excerpt(long, 40);
  assert.ok(out.length <= 43);
  assert.equal(out.endsWith('...'), true);
  assert.equal(out.includes(AWS), false);
  assert.equal(excerpt('exact-length-ok!!!!!!!!!', 24).endsWith('...'), false);
  assert.equal(excerpt('  spaced  ').includes('spaced'), true);
});

test('mutation target: isMinified needs long lines or a short dense file', () => {
  assert.equal(isMinified([]), false);
  assert.equal(isMinified(['a'.repeat(800), 'b'.repeat(800)]), false);
  assert.equal(isMinified(['a'.repeat(801), 'b'.repeat(801)]), true);
  assert.equal(isMinified(['a'.repeat(900)]), false);
  assert.equal(isMinified(['a'.repeat(900), 'b'.repeat(900)]), true);
  assert.equal(isMinified([...Array.from({ length: 38 }, () => 'x'), 'y'.repeat(1600)]), true);
  assert.equal(isMinified([...Array.from({ length: 39 }, () => 'x'), 'y'.repeat(1600)]), false);
  assert.equal(isMinified([...Array.from({ length: 30 }, () => 'x'), 'y'.repeat(1500)]), false);
  assert.equal(isMinified([...Array.from({ length: 30 }, () => 'x'), 'y'.repeat(1501)]), true);
});

test('mutation target: vendored min and bundle paths', () => {
  assert.equal(isVendoredPath('lib/foo.min.js'), true);
  assert.equal(isVendoredPath('assets/js/app.bundle.js'), true);
  assert.equal(isVendoredPath('src/app.js'), false);
});
