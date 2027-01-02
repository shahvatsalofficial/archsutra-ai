// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah
// The Architecture page matches src/, and diagrams are committed drawings with a text alternative.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { moduleDrift } from '../scripts/check-architecture.mjs';
import { diagramDrift, diagramId, DIR, sources } from '../scripts/diagrams.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => readFileSync(path.join(ROOT, file), 'utf8');

test('the module table lists exactly the files in src/', () => {
  const files = readdirSync(path.join(ROOT, 'src')).filter((f) => f.endsWith('.ts'));
  const page = read('docs/architecture/overview.md');
  assert.deepEqual(moduleDrift(page, files), []);
  assert.deepEqual(moduleDrift(page, [...files, 'new.ts']), ['missing from the module table: src/new.ts']);
  assert.deepEqual(moduleDrift(page, files.filter((f) => f !== 'lsp.ts')), ['in the module table but not in src/: src/lsp.ts']);
  assert.match(moduleDrift('', files)[0], /^NOT_RUN/);
});

test('every diagram is drawn, and nothing stale is left', () => {
  const ids = [...sources().keys()];
  assert.deepEqual(diagramDrift(ids, readdirSync(DIR)), []);
  assert.equal(diagramDrift([...ids, 'abc'], readdirSync(DIR)).length, 2);
  assert.match(diagramDrift(ids, [...readdirSync(DIR), 'old.svg'])[0], /unused: old\.svg/);
  assert.equal(diagramId('a\r\nb\n'), diagramId('a\nb'));
  for (const file of readdirSync(DIR)) {
    const svg = readFileSync(path.join(DIR, file), 'utf8');
    assert.match(svg, /^<svg [^>]*width="\d+"/, file);
    assert.doesNotMatch(svg, /<script|<foreignObject|@import|(href|src)="https?:/, file);
  }
  assert.doesNotMatch(read('scripts/diagrams.mjs'), /\.innerHTML\s*=/);
});

test('pages show the drawing with a text alternative and load no diagram script', () => {
  const html = read('docs/architecture/overview.html');
  const images = [...html.matchAll(/<img class="theme-light" src="([^"]*diagrams\/[^"]+)" alt="Diagram: [^"]+"/g)];
  assert.equal(images.length, 7);
  for (const [, src] of images) assert.ok(existsSync(path.join(ROOT, 'docs/architecture', src)), src);
  assert.equal((html.match(/<summary>Diagram as text<\/summary>/g) ?? []).length, 7);
  assert.doesNotMatch(read('docs/assets/site.js'), /mermaid|cdn\.jsdelivr/i);
  assert.match(read('docs/handbook/04-architecture.md'), /\.\.\/architecture\/overview\.md/);
});

test('architecture view passes offline and a page with no drawing fails', () => {
  const clean = spawnSync(process.execPath, ['scripts/check-architecture-view.mjs'], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(clean.status, 0, clean.stderr);
  const dir = mkdtempSync(path.join(tmpdir(), 'archsutra-arch-'));
  const bad = path.join(dir, 'overview.html');
  writeFileSync(bad, '<!doctype html><html><body><h1>Architecture</h1><p>No drawing.</p></body></html>');
  const failed = spawnSync(process.execPath, [path.join(ROOT, 'scripts/check-architecture-view.mjs'), bad], { encoding: 'utf8' });
  assert.equal(failed.status, 1);
  assert.match(failed.stderr, /drawings/);
});
