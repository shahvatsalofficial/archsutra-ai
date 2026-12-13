import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile, mkdir, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { inlineDiagram } from '../dist/html.js';

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const run = (args, cwd) => spawnSync(process.execPath, [path.join(REPO, 'dist', 'cli.js'), ...args], { cwd, encoding: 'utf8' });

test('inline diagram is SVG and keeps the source', () => {
  const html = inlineDiagram('flowchart TD\n  api --> db');
  assert.match(html, /<svg/);
  assert.match(html, /api/);
  assert.doesNotMatch(html, /cdn\.jsdelivr\.net/);
});

test('export HTML never loads the Mermaid CDN', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'as-look-'));
  await mkdir(path.join(dir, 'src'), { recursive: true });
  await writeFile(path.join(dir, 'src', 'a.ts'), 'export const a = 1;\n');
  await writeFile(path.join(dir, 'README.md'), '# a\n');
  const exported = run(['export', '.', '--output', 'out'], dir);
  assert.equal(exported.status, 0, exported.stderr);
  const page = await readFile(path.join(dir, 'out', 'current-state.html'), 'utf8');
  assert.equal(page.includes('cdn.jsdelivr.net'), false);
  assert.match(page, /<svg/);
  assert.match(page, /connect-src 'none'/);
  await rm(dir, { recursive: true, force: true });
});

test('--lang rejects an unknown code and accepts hi', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'as-lang-'));
  const bad = run(['--lang', 'zz', 'version'], dir);
  assert.equal(bad.status, 2);
  assert.match(bad.stderr, /AS-E002/);
  const ok = run(['--lang', 'hi', '--plain', 'version'], dir);
  assert.equal(ok.status, 0, ok.stderr);
  assert.match(ok.stderr, /ArchSutra AI/);
  await rm(dir, { recursive: true, force: true });
});
