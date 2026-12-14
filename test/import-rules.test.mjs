import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { archunitPatch, cruiserPatch, linterPatch, mergePatch } from '../dist/import-rules.js';
import { parseConfig } from '../dist/config.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const CLI = path.join(ROOT, 'dist', 'cli.js');
const FIXTURE = path.join(ROOT, 'fixtures', 'foreign-rules');

test('dependency-cruiser JSON copies a folder rule and a cycle, and names the rest', () => {
  const patch = cruiserPatch(JSON.stringify({
    forbidden: [
      { name: 'not-to-test', severity: 'error', from: { path: '^src' }, to: { path: '^test' } },
      { name: 'no-cycles', to: { circular: true } },
      { name: 'no-orphans', to: { orphan: true } },
      { name: 'regex-path', from: { path: '^src/[^/]+' }, to: { path: '^test' } },
    ],
  }), true);
  assert.deepEqual(patch.boundaries, [{ from: 'src', to: 'test', allow: false }]);
  assert.equal(patch.maxCycles, 0);
  assert.equal(patch.notes.filter((note) => note.status === 'converted').length, 2);
  assert.match(patch.notes.find((note) => note.name === 'no-orphans').reason, /orphan/);
  assert.match(patch.notes.find((note) => note.name === 'regex-path').reason, /regular expression/);
});

test('a JavaScript dependency-cruiser file is not executed', () => {
  const text = "module.exports = { forbidden: [ { name: 'literal', from: { path: '^src' }, to: { path: '^test' } }, { name: 'fn', to: { path: something() } } ] };\nthrow new Error('executed');\n";
  const patch = cruiserPatch(text, false);
  assert.equal(patch.boundaries.length, 1);
  assert.match(patch.notes.find((note) => note.status === 'unsupported').reason, /function/);
  assert.equal(patch.notes.some((note) => note.reason.includes('executed')), false);
});

test('import-linter copies forbidden modules and skips an unknown contract', () => {
  const text = [
    '[importlinter]',
    'root_packages = sample',
    '',
    '[importlinter:contract:domain]',
    'name = Domain does not import adapters',
    'type = forbidden',
    'source_modules =',
    '    sample.domain',
    'forbidden_modules =',
    '    sample.adapters',
    '',
    '[importlinter:contract:custom]',
    'name = Custom contract',
    'type = custom',
    '',
  ].join('\n');
  const patch = linterPatch(text);
  assert.deepEqual(patch.boundaries, [{ from: 'sample/domain', to: 'sample/adapters', allow: false }]);
  assert.match(patch.notes.find((note) => note.name === 'Custom contract').reason, /custom/);
});

test('ArchUnit text and a noClasses rule become forbidden boundaries', () => {
  const java = 'noClasses().that().resideInAPackage("..domain..").should().dependOnClassesThat().resideInAPackage("..infra..");\n';
  const fromJava = archunitPatch(java, 'DomainArchTest.java');
  assert.deepEqual(fromJava.boundaries, [{ from: 'domain', to: 'infra', allow: false }]);
  const plain = archunitPatch('forbidden api db\nonlyDependOn web\n', 'archunit-rules.txt');
  assert.deepEqual(plain.boundaries, [{ from: 'api', to: 'db', allow: false }]);
  assert.match(plain.notes.find((note) => note.status === 'unsupported').reason, /onlyDependOn/);
});

test('import-rules dry-run writes nothing and a real run writes a valid config', async () => {
  const dry = spawnSync(process.execPath, [CLI, 'import-rules', FIXTURE, '--dry-run'], { encoding: 'utf8' });
  assert.equal(dry.status, 0, dry.stderr);
  assert.match(dry.stdout, /not executed/);
  assert.match(dry.stdout, /Not copied/);
  assert.match(dry.stdout, /no-orphans/);
  assert.equal(await readFile(path.join(FIXTURE, '.archsutra', 'config.json'), 'utf8').catch(() => ''), '');
  const dir = await mkdtemp(path.join(tmpdir(), 'archsutra-import-'));
  await writeFile(path.join(dir, '.dependency-cruiser.json'), await readFile(path.join(FIXTURE, '.dependency-cruiser.json')));
  const wrote = spawnSync(process.execPath, [CLI, 'import-rules', dir], { encoding: 'utf8' });
  assert.equal(wrote.status, 0, wrote.stderr);
  const config = parseConfig(JSON.parse(await readFile(path.join(dir, '.archsutra', 'config.json'), 'utf8')));
  assert.equal(config.boundaries.some((row) => row.from === 'src' && row.to === 'test' && row.allow === false), true);
  assert.equal(config.fitness.some((row) => row.id === 'imported-cycles' && row.maxCycles === 0), true);
  await rm(dir, { recursive: true, force: true });
});

test('an existing cycle budget is not overwritten', () => {
  const patch = cruiserPatch(JSON.stringify({ forbidden: [{ name: 'no-cycles', to: { circular: true } }] }), true);
  const merged = mergePatch({
    preset: 'layered',
    moduleDepth: 1,
    layers: [],
    boundaries: [],
    fitness: [{ id: 'keep-cycles', maxCycles: 2 }],
    customRules: [],
    aliases: {},
  }, [patch]);
  assert.equal(merged.config.fitness.some((row) => row.id === 'imported-cycles'), false);
  assert.match(merged.notes[0].reason, /already set/);
});
