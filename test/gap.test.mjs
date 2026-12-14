// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah

import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import dns from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import { pathToFileURL, fileURLToPath } from 'node:url';

import { readLines, walk, clearTextCache } from '../dist/fsutil.js';
import { runAudit } from '../dist/audit.js';
import { lineRuleSources, credentialPatternSources, extraScanSources } from '../dist/audit.js';
import { secretPatternSources } from '../dist/redact.js';
import { COMMAND_NETWORK, installOfflineGuard } from '../dist/offline.js';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CLI = path.join(REPO, 'dist', 'cli.js');

async function tmp(name) {
  return mkdtemp(path.join(tmpdir(), `archsutra-${name}-`));
}

function run(args, cwd = REPO, env = process.env) {
  return spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: 'utf8', env });
}

test('--offline refuses a socket, DNS, and fetch in that process', () => {
  const spec = pathToFileURL(path.join(REPO, 'dist', 'offline.js')).href;
  const child = spawnSync(process.execPath, ['--input-type=module', '-e', `
import net from 'node:net';
import dns from 'node:dns';
import { installOfflineGuard } from ${JSON.stringify(spec)};
installOfflineGuard();
let refused = 0;
const mark = (e) => { if (String(e && e.message).includes('refused a network call')) refused++; };
try { new net.Socket().connect(9, '127.0.0.1'); } catch (e) { mark(e); }
try { dns.lookup('localhost', () => {}); } catch (e) { mark(e); }
try { await fetch('http://127.0.0.1/'); } catch (e) { mark(e); }
if (refused !== 3) { console.log('refused ' + refused); process.exit(1); }
console.log('refused 3');
`], { encoding: 'utf8' });
  assert.equal(child.status, 0, child.stderr || child.stdout);
  assert.match(child.stdout, /refused 3/);
  const saved = {
    connect: net.Socket.prototype.connect,
    lookup: dns.lookup,
    promisesLookup: dns.promises.lookup,
    httpRequest: http.request,
    httpsRequest: https.request,
    httpGet: http.get,
    httpsGet: https.get,
    fetch: globalThis.fetch,
  };
  installOfflineGuard();
  try {
    assert.throws(() => new net.Socket().connect(9, '127.0.0.1'), /refused a network call/);
  } finally {
    net.Socket.prototype.connect = saved.connect;
    dns.lookup = saved.lookup;
    dns.promises.lookup = saved.promisesLookup;
    http.request = saved.httpRequest;
    https.request = saved.httpsRequest;
    http.get = saved.httpGet;
    https.get = saved.httpsGet;
    globalThis.fetch = saved.fetch;
  }
  const version = run(['version'], REPO, { ...process.env, ARCHSUTRA_OFFLINE: '1' });
  assert.equal(version.status, 0, version.stderr);
});

test('every command is listed as opening no socket, and macOS stays out of CI', async () => {
  const help = run(['--help']).stdout;
  const commands = [...help.matchAll(/^  ([a-z][a-z-]+)\s/gm)].map((m) => m[1]).concat('help', 'version');
  const opens = new Set(['intel-sync', 'explain', 'serve']);
  for (const command of commands) assert.equal(COMMAND_NETWORK[command], opens.has(command) ? 'yes' : 'no', command);
  for (const command of Object.keys(COMMAND_NETWORK)) assert.equal(commands.includes(command), true, command);
  const handbook = await readFile(path.join(REPO, 'docs', 'handbook', '06-cli-reference.md'), 'utf8');
  for (const command of commands) assert.match(handbook, new RegExp(`\\| \`${command}\` \\| ${opens.has(command) ? 'yes' : 'no'}`));
  assert.match(handbook, /npm pack/);
  assert.match(handbook, /network namespace/);
  const ci = await readFile(path.join(REPO, '.github', 'workflows', 'ci.yml'), 'utf8');
  const quality = await readFile(path.join(REPO, '.github', 'workflows', 'quality.yml'), 'utf8');
  assert.equal(ci.includes('macos'), false);
  assert.equal(quality.includes('macos'), false);
  assert.match(quality, /unshare --net/);
  assert.match(quality, /audit \. --offline --fail-on high/);
});

test('every shipped pattern finishes on a 1 MB line', { timeout: 60_000 }, () => {
  const rows = [
    ...lineRuleSources(),
    ...credentialPatternSources(),
    ...secretPatternSources(),
    ...extraScanSources(),
  ];
  assert.ok(rows.length >= 40, `only ${rows.length} patterns`);
  const inputs = ['a'.repeat(1_000_000), `function(){${'a'.repeat(1_000_000 - 11)}`];
  for (const input of inputs) assert.equal(input.length, 1_000_000);
  for (const row of rows) {
    const re = new RegExp(row.source, row.flags);
    for (const input of inputs) {
      const started = Date.now();
      re.lastIndex = 0;
      re.test(input);
      const ms = Date.now() - started;
      assert.ok(ms < 1000, `${row.id} took ${ms}ms`);
    }
  }
});

test('UTF-16 with or without a BOM is scanned, and a NUL that is not UTF-16 stays binary', async () => {
  const dir = await tmp('utf16');
  await mkdir(path.join(dir, 'src'), { recursive: true });
  const le = Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from('eval(userInput);\n', 'utf16le')]);
  const lePath = path.join(dir, 'src', 'le.js');
  await writeFile(lePath, le);
  clearTextCache();
  const lines = await readLines({ rel: 'src/le.js', abs: lePath, size: le.length, ext: '.js' });
  assert.equal(lines[0], 'eval(userInput);');
  assert.equal(lines[0].includes('\uFEFF'), false);
  const res = await runAudit(dir);
  assert.equal(res.findings.some((f) => f.rule === 'AS-SEC-004' && f.evidence.some((e) => e.path === 'src/le.js' && e.startLine === 1)), true);

  const beBody = Buffer.from('eval(userInput);\n', 'utf16le');
  const swapped = Buffer.alloc(beBody.length);
  for (let i = 0; i + 1 < beBody.length; i += 2) {
    swapped[i] = beBody[i + 1];
    swapped[i + 1] = beBody[i];
  }
  const be = Buffer.concat([Buffer.from([0xfe, 0xff]), swapped]);
  const bePath = path.join(dir, 'src', 'be.js');
  await writeFile(bePath, be);
  clearTextCache();
  const beLines = await readLines({ rel: 'src/be.js', abs: bePath, size: be.length, ext: '.js' });
  assert.equal(beLines[0], 'eval(userInput);');

  const raw = Buffer.from('eval(userInput);\n', 'utf16le');
  const rawPath = path.join(dir, 'src', 'raw.js');
  await writeFile(rawPath, raw);
  clearTextCache();
  const rawLines = await readLines({ rel: 'src/raw.js', abs: rawPath, size: raw.length, ext: '.js' });
  assert.equal(rawLines[0], 'eval(userInput);');
  const binary = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0x0d, 0x0a, 0x1a]);
  const binaryPath = path.join(dir, 'src', 'blob.bin');
  await writeFile(binaryPath, binary);
  clearTextCache();
  const binaryLines = await readLines({ rel: 'src/blob.bin', abs: binaryPath, size: binary.length, ext: '.bin' });
  assert.equal(binaryLines, null);
  await rm(dir, { recursive: true, force: true });
});

test('a path longer than 260 characters is a forward-slash relative path', async () => {
  const dir = await tmp('longpath');
  const seg = 'p'.repeat(40);
  let cur = dir;
  for (let i = 0; i < 8; i++) cur = path.join(cur, seg);
  const abs = path.join(cur, 'note.ts');
  assert.ok(abs.length > 260, `path length ${abs.length}`);
  try {
    await mkdir(cur, { recursive: true });
    await writeFile(abs, 'export const n = 1;\n');
  } catch (err) {
    if (err && err.code === 'ENAMETOOLONG') {
      throw new Error(`ENAMETOOLONG at ${abs.length} characters. The operating system did not create the long path.`);
    }
    throw err;
  }
  const corpus = await walk(dir);
  const hit = corpus.files.find((f) => f.abs === abs || f.rel.endsWith('note.ts'));
  assert.ok(hit, 'long path was not walked');
  assert.equal(hit.rel.includes('\\'), false);
  assert.equal(hit.rel.endsWith('note.ts'), true);
  await rm(dir, { recursive: true, force: true });
});

test('a case-insensitive disk lists one readme', async () => {
  if (process.platform !== 'win32') return;
  const dir = await tmp('case');
  await writeFile(path.join(dir, 'Readme.md'), '# one\n');
  await writeFile(path.join(dir, 'README.md'), '# two\n');
  const corpus = await walk(dir);
  const readmes = corpus.files.filter((f) => f.rel.toLowerCase() === 'readme.md');
  assert.equal(readmes.length, 1);
  await rm(dir, { recursive: true, force: true });
});
