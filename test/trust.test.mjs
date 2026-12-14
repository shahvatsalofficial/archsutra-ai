// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah

import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, readdir, rm, utimes } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash, generateKeyPairSync } from 'node:crypto';
import { fileURLToPath } from 'node:url';

import { writeReports, UsageError } from '../dist/write.js';
import { readLines, walk, clearTextCache } from '../dist/fsutil.js';
import { excerpt } from '../dist/redact.js';
import { runAudit } from '../dist/audit.js';
import { esc, renderMarkdownHtml } from '../dist/html.js';
import { buildStatement, intelBundleSha256, signBytes, statementBytes, verifyEnvelope } from '../dist/sign.js';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CLI = path.join(REPO, 'dist', 'cli.js');
const FAKE_AWS = ['AKIA', 'ABCDEFGHIJKLMNOP'].join('');

async function tmp(name) {
  return mkdtemp(path.join(tmpdir(), `archsutra-${name}-`));
}
function run(args, cwd = REPO) {
  return spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: 'utf8' });
}
function pemPair() {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  return {
    privatePem: privateKey.export({ type: 'pkcs8', format: 'pem' }),
    publicPem: publicKey.export({ type: 'spki', format: 'pem' }),
  };
}
const opts = (dir) => ({ dry: false, force: false, backupDir: path.join(dir, 'backup') });

test('writeReports renames into place, keeps a lock from surviving, and refuses a foreign file', async () => {
  const dir = await tmp('write');
  await writeReports(dir, [{ path: 'a.txt', content: 'hi' }], opts(dir));
  const names = await readdir(dir);
  assert.equal(names.includes('.archsutra-write.lock'), false);
  assert.equal(names.some((n) => n.endsWith('.tmp')), false);
  assert.equal(await readFile(path.join(dir, 'a.txt'), 'utf8'), 'hi');
  await assert.rejects(() => writeReports(dir, [{ path: 'a.txt', content: 'no' }], opts(dir)), UsageError);
  assert.equal(await readFile(path.join(dir, 'a.txt'), 'utf8'), 'hi');
  await assert.rejects(() => writeReports(dir, [{ path: '../escape.txt', content: 'x' }], opts(dir)), /Refusing report path/);
  await rm(dir, { recursive: true, force: true });
});

test('a stale write lock is replaced and two writers both finish', async () => {
  const dir = await tmp('lock');
  await mkdir(dir, { recursive: true });
  const lock = path.join(dir, '.archsutra-write.lock');
  await writeFile(lock, '');
  const old = new Date(Date.now() - 60_000);
  await utimes(lock, old, old);
  await writeReports(dir, [{ path: 'kept.txt', content: 'one' }], opts(dir));
  assert.equal(await readFile(path.join(dir, 'kept.txt'), 'utf8'), 'one');
  await Promise.all([
    writeReports(dir, [{ path: 'one.json', content: '{"n":1}\n' }], opts(dir)),
    writeReports(dir, [{ path: 'two.json', content: '{"n":2}\n' }], opts(dir)),
  ]);
  assert.equal(JSON.parse(await readFile(path.join(dir, 'one.json'), 'utf8')).n, 1);
  assert.equal(JSON.parse(await readFile(path.join(dir, 'two.json'), 'utf8')).n, 2);
  const names = await readdir(dir);
  assert.equal(names.includes('.archsutra-write.lock'), false);
  await rm(dir, { recursive: true, force: true });
});

test('a corrupt architecture register still refuses a foreign file', async () => {
  const dir = await tmp('reg');
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, 'architecture-register.json'), '{', 'utf8');
  await writeFile(path.join(dir, 'notes.md'), 'mine', 'utf8');
  await assert.rejects(() => writeReports(dir, [{ path: 'notes.md', content: '<!-- archsutra:generated -->\nnew\n' }], opts(dir)), UsageError);
  assert.equal(await readFile(path.join(dir, 'notes.md'), 'utf8'), 'mine');
  await rm(dir, { recursive: true, force: true });
});

test('UTF-8 BOM and CRLF keep the real line numbers, and walk uses forward slashes', async () => {
  const dir = await tmp('bom');
  const abs = path.join(dir, 'src', 'app', 'a.ts');
  await mkdir(path.dirname(abs), { recursive: true });
  await writeFile(abs, Buffer.concat([
    Buffer.from([0xef, 0xbb, 0xbf]),
    Buffer.from(`const key = "${FAKE_AWS}";\r\neval(userInput);\r\n`, 'utf8'),
  ]));
  clearTextCache();
  const lines = await readLines({ rel: 'src/app/a.ts', abs, size: 80, ext: '.ts' });
  assert.equal(lines[0].startsWith('const'), true);
  assert.equal(lines[0].includes('\uFEFF'), false);
  assert.equal(lines[1], 'eval(userInput);');
  const corpus = await walk(dir);
  const hit = corpus.files.find((f) => f.rel.endsWith('a.ts'));
  assert.equal(hit.rel.includes('\\'), false);
  assert.equal(hit.rel, 'src/app/a.ts');
  const res = await runAudit(dir);
  assert.equal(res.findings.find((f) => f.rule === 'AS-SEC-001').evidence[0].startLine, 1);
  assert.equal(res.findings.find((f) => f.rule === 'AS-SEC-004').evidence.some((e) => e.startLine === 2), true);
  await rm(dir, { recursive: true, force: true });
});

test('a line over 2000 characters skips line rules, still reports a secret, and a short finding still fires', async () => {
  const dir = await tmp('long');
  await mkdir(path.join(dir, 'src'), { recursive: true });
  const filler = Array.from({ length: 40 }, () => 'const n = 1;').join('\n');
  await writeFile(path.join(dir, 'src', 'big.ts'), `const key = "${FAKE_AWS}"; ${'a'.repeat(3000)}\n${filler}\n`, 'utf8');
  await writeFile(path.join(dir, 'src', 'short.ts'), 'eval(userInput);\n', 'utf8');
  const started = Date.now();
  const res = await runAudit(dir);
  assert.ok(Date.now() - started < 2000);
  assert.equal(res.findings.some((f) => f.rule === 'AS-SEC-001' && f.evidence.some((e) => e.path.endsWith('big.ts'))), true);
  assert.equal(res.findings.some((f) => f.rule === 'AS-SEC-004' && f.evidence.some((e) => e.path.endsWith('big.ts'))), false);
  assert.equal(res.findings.some((f) => f.rule === 'AS-SEC-004' && f.evidence.some((e) => e.path.endsWith('short.ts'))), true);
  await rm(dir, { recursive: true, force: true });
});

test('excerpts drop terminal controls and HTML escapes untrusted text', () => {
  assert.equal(excerpt('eval(\u001b[31mx)').includes('\u001b'), false);
  assert.equal(esc('<script>alert(1)</script>'), '&lt;script&gt;alert(1)&lt;/script&gt;');
  const offline = renderMarkdownHtml('```mermaid\ngraph TD\n  A-->B\n```\n', 't', { offline: true });
  const bundle = 'mermaid.esm.min.mjs';
  assert.equal(offline.includes(bundle), false);
  assert.match(offline, /connect-src 'none'/);
  assert.match(offline, /pre class="mermaid"/);
  const online = renderMarkdownHtml('```mermaid\ngraph TD\n  A-->B\n```\n', 't');
  assert.equal(online.includes(bundle), false);
  assert.match(online, /<svg/);
});

test('rules list, show, and test', () => {
  const list = run(['rules', 'list']);
  assert.equal(list.status, 0);
  assert.match(list.stdout, /AS-SEC-001/);
  assert.match(list.stdout, /AS-DOC-002/);
  const show = run(['rules', 'show', 'AS-SEC-001']);
  assert.equal(show.status, 0);
  assert.match(show.stdout, /CWE-798/);
  assert.match(show.stdout, /Maturity: stable/);
  assert.match(show.stdout, /Since: /);
  const pack = run(['rules', 'show', 'AS-DB-001']);
  assert.equal(pack.status, 0, pack.stderr);
  assert.match(pack.stdout, /CWE-/);
  assert.equal(run(['rules', 'show', 'AS-NO-999']).status, 2);
  const check = run(['rules', 'test']);
  assert.equal(check.status, 0, check.stderr);
  assert.match(check.stdout, /101 catalog ids/);
});

test('bug-report writes a local redacted bundle', async () => {
  const dir = await tmp('bugrep');
  const out = path.join(dir, 'bundle');
  const res = run(['bug-report', '--output', 'bundle'], dir);
  assert.equal(res.status, 0, `${res.stderr}\n${res.stdout}`);
  assert.match(res.stdout, /SHA-256/);
  const body = JSON.parse(await readFile(path.join(out, 'bug-report.json'), 'utf8'));
  assert.equal(body.tool, 'archsutra-ai');
  assert.equal(typeof body.version, 'string');
  assert.match(body.note, /redacted/i);
  const readme = await readFile(path.join(out, 'README.txt'), 'utf8');
  assert.match(readme, /bug-report/i);
  assert.match(readme, /SHA-256/);
  const dry = run(['bug-report', '--output', 'bundle', '--dry-run'], dir);
  assert.equal(dry.status, 0);
  assert.match(dry.stdout, /Would write/);
});

test('sign and verify-report round-trip, and a bad key or a tampered envelope fails', async () => {
  const dir = await tmp('sign');
  const { privatePem, publicPem } = pemPair();
  const other = pemPair();
  await writeFile(path.join(dir, 'priv.pem'), privatePem);
  await writeFile(path.join(dir, 'pub.pem'), publicPem);
  await writeFile(path.join(dir, 'other.pem'), other.publicPem);
  await writeFile(path.join(dir, 'report.json'), '{"ok":true}\n', 'utf8');
  assert.equal(run(['sign', 'report.json'], dir).status, 2);
  assert.equal(run(['sign', 'report.json', '--key', 'missing.pem'], dir).status, 2);
  assert.equal(run(['sign', 'report.json', '--key', 'pub.pem'], dir).status, 2);
  const signed = run(['sign', 'report.json', '--key', 'priv.pem'], dir);
  assert.equal(signed.status, 0, signed.stderr);
  const ok = run(['verify-report', 'report.json.dsse.json', '--key', 'pub.pem'], dir);
  assert.equal(ok.status, 0, ok.stderr);
  assert.match(ok.stdout, /^ok [0-9a-f]{64}/);
  const wrong = run(['verify-report', 'report.json.dsse.json', '--key', 'other.pem'], dir);
  assert.equal(wrong.status, 4);
  const envelope = JSON.parse(await readFile(path.join(dir, 'report.json.dsse.json'), 'utf8'));
  envelope.payload = Buffer.from('{"ok":false}\n', 'utf8').toString('base64');
  await writeFile(path.join(dir, 'report.json.dsse.json'), JSON.stringify(envelope), 'utf8');
  assert.equal(run(['verify-report', 'report.json.dsse.json', '--key', 'pub.pem'], dir).status, 4);
  const unit = signBytes(Buffer.from('payload'), privatePem);
  assert.equal(verifyEnvelope(unit, publicPem).ok, true);
  assert.equal(verifyEnvelope(unit, other.publicPem).ok, false);
  const statement = buildStatement({
    toolVersion: '0.3.0',
    rules: [{ id: 'AS-SEC-001', title: 'Possible hard-coded credential' }],
    repoCommit: null,
    generatedAt: '2026-12-09T00:00:00.000Z',
    artifacts: [{ path: 'findings.json', sha256: 'ab' }],
  });
  assert.equal(statement.tool, 'archsutra-ai');
  assert.equal(statement.intelBundle, 'not-shipped');
  assert.equal(statement.intelBundleSha256, intelBundleSha256());
  assert.equal(verifyEnvelope(signBytes(statementBytes(statement), privatePem), publicPem).ok, true);
  await rm(dir, { recursive: true, force: true });
});

test('audit --offline omits the CDN and --sign writes a findings envelope', async () => {
  const dir = await tmp('audit');
  await mkdir(path.join(dir, 'src'), { recursive: true });
  await writeFile(path.join(dir, 'src', 'a.ts'), 'export const a = 1;\n', 'utf8');
  await writeFile(path.join(dir, 'README.md'), '# a\n', 'utf8');
  const { privatePem, publicPem } = pemPair();
  await writeFile(path.join(dir, 'priv.pem'), privatePem);
  await writeFile(path.join(dir, 'pub.pem'), publicPem);
  assert.equal(run(['audit', '.', '--sign', 'priv.pem'], dir).status, 2);
  const exported = run(['export', '.', '--output', 'out', '--offline', '--sign', 'priv.pem'], dir);
  assert.equal(exported.status, 0, exported.stderr);
  const page = await readFile(path.join(dir, 'out', 'current-state.html'), 'utf8');
  assert.equal(page.includes('mermaid.esm.min.mjs'), false);
  assert.match(page, /connect-src 'none'/);
  const verified = run(['verify-report', 'out/findings.json.dsse.json', '--key', 'pub.pem'], dir);
  assert.equal(verified.status, 0, verified.stderr);
  assert.match(verified.stdout, /^ok [0-9a-f]{64}/);
  assert.match(verified.stdout, /rule-set [0-9a-f]{64}/);
  assert.match(verified.stdout, /intel-bundle not-shipped [0-9a-f]{64}/);
  const envelope = JSON.parse(await readFile(path.join(dir, 'out', 'findings.json.dsse.json'), 'utf8'));
  const payload = JSON.parse(Buffer.from(envelope.payload, 'base64').toString('utf8'));
  const pkg = JSON.parse(await readFile(path.join(REPO, 'package.json'), 'utf8'));
  assert.equal(payload.tool, 'archsutra-ai');
  assert.equal(payload.toolVersion, pkg.version);
  assert.match(payload.ruleSetSha256, /^[0-9a-f]{64}$/);
  assert.equal(payload.intelBundle, 'not-shipped');
  assert.equal(payload.intelBundleSha256, createHash('sha256').update('not-shipped').digest('hex'));
  const findings = await readFile(path.join(dir, 'out', 'findings.json'));
  const listed = payload.artifacts.find((row) => row.path === 'findings.json');
  assert.equal(listed.sha256, createHash('sha256').update(findings).digest('hex'));
  await rm(dir, { recursive: true, force: true });
});
