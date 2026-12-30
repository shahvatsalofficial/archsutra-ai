import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { runAudit } from '../dist/audit.js';
import { goImportSpecs } from '../dist/imports.js';
import { buildMap } from '../dist/map.js';

async function put(root, rel, content) {
  const full = path.join(root, rel);
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, content, 'utf8');
}

test('Go import graph reports a module cycle via AS-ARC-001 (block and single-line imports)', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'archsutra-go-cycle-'));
  try {
    await put(root, 'go.mod', 'module example.com/app\n\ngo 1.22\n');
    await put(
      root,
      'src/alpha/alpha.go',
      'package alpha\n\nimport (\n\t"fmt"\n\t"example.com/app/src/beta"\n)\n\nfunc Run() { fmt.Println(beta.Name) }\n',
    );
    await put(
      root,
      'src/beta/beta.go',
      'package beta\n\nimport _ "example.com/app/src/alpha"\n\nconst Name = "beta"\n',
    );
    const m = await buildMap(root);
    assert.ok(m.cycles.length >= 1, `expected Go cycle, got ${JSON.stringify(m.cycles)}`);
    const audit = await runAudit(root);
    assert.ok(
      audit.findings.some((f) => f.rule === 'AS-ARC-001'),
      'expected AS-ARC-001 finding for Go import cycle',
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('Go import graph ignores quoted strings with slashes outside import statements', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'archsutra-go-strings-'));
  try {
    await put(root, 'go.mod', 'module example.com/app\n\ngo 1.22\n');
    await put(
      root,
      'src/alpha/alpha.go',
      'package alpha\n\nimport "example.com/app/src/beta"\n\nvar _ = beta.Name\n',
    );
    await put(
      root,
      'src/beta/beta.go',
      'package beta\n\nconst Name = "beta"\nconst Route = "example.com/app/src/alpha"\n',
    );
    const m = await buildMap(root);
    assert.deepEqual(m.cycles, []);
    const audit = await runAudit(root);
    assert.equal(
      audit.findings.filter((f) => f.rule === 'AS-ARC-001').length,
      0,
    );
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test('Go import blocks survive ")" in comments and ";" separated specs', () => {
  const specs = (src) => goImportSpecs(src.split('\n'), src.split('\n').map(() => false)).map((x) => x.spec);
  assert.deepEqual(specs('import (\n\t"a/x" // driver (postgres)\n\t"a/y"\n)'), ['a/x', 'a/y']);
  assert.deepEqual(specs('import ( // third party (x)\n\t"a/y"\n)'), ['a/y']);
  assert.deepEqual(specs('import (\n\t"a/x" /* (old) */\n\t"a/y"\n)'), ['a/x', 'a/y']);
  assert.deepEqual(specs('import ("a/x"; "a/y")'), ['a/x', 'a/y']);
  assert.deepEqual(specs('import (\n\t"a/y"\n)\nconst s = "a/z"'), ['a/y']);
});

test('many unclosed comment openers on one line stay fast', () => {
  const started = Date.now();
  assert.deepEqual(goImportSpecs(['/*a'.repeat(100000)], [false]), []);
  assert.ok(Date.now() - started < 5000);
});
