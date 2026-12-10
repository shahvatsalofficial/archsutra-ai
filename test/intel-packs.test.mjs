// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah

import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { mkdtemp, mkdir, writeFile, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { scanDb, dbDrafts, DB_RULE_IDS } from '../dist/pack-db.js';
import { scanCloud, cloudDrafts, CLOUD_RULE_IDS } from '../dist/pack-cloud.js';
import { parseAllowlist, scanSecretsV2, secretV2Drafts } from '../dist/pack-secrets-v2.js';
import { runPublishCheck, providerRevokeGuide } from '../dist/intel-response.js';
import { buildBrief, renderBriefMarkdown, recordTrend } from '../dist/intel-watch.js';
import { buildOpenVex } from '../dist/intel-vex.js';
import { answerQuestion } from '../dist/intel-ask.js';
import { walk } from '../dist/fsutil.js';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CLI = path.join(REPO, 'dist', 'cli.js');
const NOW = new Date('2026-12-10T00:00:00Z');
const run = (args, cwd = REPO) => spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: 'utf8' });

async function project(files) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'archsutra-packs-'));
  for (const [rel, text] of Object.entries(files)) {
    await mkdir(path.dirname(path.join(dir, rel)), { recursive: true });
    await writeFile(path.join(dir, rel), text);
  }
  return dir;
}

test('DB pack detects insecure database configs and redacts URI passwords', () => {
  assert.equal(DB_RULE_IDS.length, 8);
  const fakePw = ['super', 'secret99'].join('');
  const hits1 = scanDb('config/db.env', [`DATABASE_URL=postgres://admin:${fakePw}@db.local:5432/app?sslmode=disable`]);
  assert.equal(hits1.some((h) => h.rule === 'AS-DB-001'), true);
  assert.equal(hits1.some((h) => h.rule === 'AS-DB-007'), true);
  assert.equal(hits1.some((h) => h.excerpt.includes(fakePw)), false, 'password must be redacted');

  assert.equal(scanDb('redis.conf', ['bind 0.0.0.0', 'protected-mode no']).some((h) => h.rule === 'AS-DB-002'), true);
  assert.equal(scanDb('pg_hba.conf', ['host all all 0.0.0.0/0 trust']).some((h) => h.rule === 'AS-DB-003'), true);
  assert.equal(scanDb('pg_hba.conf', ['host all all 127.0.0.1/32 scram-sha-256']).length, 0);
  const tf = scanDb('infra/rds.tf', ['publicly_accessible = true', 'storage_encrypted = false', 'backup_retention_period = 0']);
  assert.deepEqual(tf.map((h) => h.rule).sort(), ['AS-DB-004', 'AS-DB-005', 'AS-DB-006']);
  assert.equal(scanDb('kafka.properties', ['allow.everyone.if.no.acl.found=true']).some((h) => h.rule === 'AS-DB-008'), true);

  const byRule = new Map([['AS-DB-001', [{ path: 'db.env', startLine: 1, kind: 'observed', excerpt: 'x' }]]]);
  assert.equal(dbDrafts(byRule).length, 1);
});

test('Cloud pack detects IAM wildcards, public buckets, open firewalls, and K8s risks', () => {
  assert.equal(CLOUD_RULE_IDS.length, 8);
  const tf = scanCloud('infra/main.tf', [
    'actions = ["*"]',
    'acl = "public-read"',
    'from_port = 22',
    'cidr_blocks = ["0.0.0.0/0"]',
    'encrypted = false',
    'http_tokens = "optional"',
    'enable_logging = false',
  ]);
  const rules = new Set(tf.map((h) => h.rule));
  for (const r of ['AS-CLD-001', 'AS-CLD-002', 'AS-CLD-003', 'AS-CLD-006', 'AS-CLD-007', 'AS-CLD-008']) {
    assert.equal(rules.has(r), true, r);
  }
  const k8s = scanCloud('k8s/deploy.yaml', [
    'apiVersion: v1',
    'kind: Pod',
    'privileged: true',
    'runAsUser: 0',
    'path: /var/run/docker.sock',
  ]);
  assert.equal(k8s.some((h) => h.rule === 'AS-CLD-004'), true);
  assert.equal(k8s.some((h) => h.rule === 'AS-CLD-005'), true);
  assert.equal(scanCloud('src/app.ts', ['actions = ["*"]']).length, 0);

  const byRule = new Map([['AS-CLD-001', [{ path: 'main.tf', startLine: 1, kind: 'observed', excerpt: 'x' }]]]);
  assert.equal(cloudDrafts(byRule).length, 1);
});

test('Secrets v2 scans provider tokens, notebooks, and honors allowlist with reasons', () => {
  const fakeGh = 'ghp_' + 'A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8';
  const hits = scanSecretsV2('src/cfg.ts', [`const t = "${fakeGh}";`]);
  assert.equal(hits.length, 1);
  assert.equal(hits[0].provider, 'GitHub');
  assert.equal(hits[0].excerpt.includes(fakeGh), false);

  const allow = parseAllowlist(JSON.stringify([{ pattern: fakeGh.slice(0, 10), reason: 'synthetic test fixture' }]));
  assert.equal(scanSecretsV2('src/cfg.ts', [`const t = "${fakeGh}";`], allow, NOW).length, 0);

  const nb = JSON.stringify({ cells: [{ source: [`token = "${fakeGh}"\n`] }] });
  assert.equal(scanSecretsV2('analysis.ipynb', [nb]).length, 1);
  assert.equal(secretV2Drafts([{ path: 'src/cfg.ts', startLine: 1, kind: 'observed', excerpt: 'x' }]).length, 1);
  assert.equal(secretV2Drafts([]).length, 0);
});

test('publish-check flags sensitive files and exposed tokens', async () => {
  assert.ok(providerRevokeGuide().length >= 10);
  const bad = await project({ '.env': 'SECRET=1\n', 'src/index.js': 'export const ok = 1;\n' });
  const res = await runPublishCheck(await walk(bad));
  assert.equal(res.ok, false);
  assert.equal(res.issues.some((i) => i.path === '.env'), true);

  const good = await project({ 'src/index.js': 'export const ok = 1;\n', 'README.md': '# ok\n' });
  const clean = run(['publish-check', good]);
  assert.equal(clean.status, 0, clean.stderr);
});

test('brief computes new/resolved findings and records trend history', async () => {
  const f1 = { id: '1', rule: 'AS-SEC-004', title: 'eval', category: 'security', severity: 'high', confidence: 'medium', evidence: [{ path: 'a.js', kind: 'observed', excerpt: 'eval(x)', fingerprint: 'fp1' }], impact: '', whyItMatters: '', fix: '', verification: '', acceptanceCriteria: '', effort: 'S', ownerType: 'dev', caveats: '', references: [] };
  const f2 = { ...f1, id: '2', rule: 'AS-DB-001', title: 'tls', evidence: [{ path: 'b.js', kind: 'observed', excerpt: 'ssl=false', fingerprint: 'fp2' }] };
  const digest = buildBrief([f2], [f1], NOW);
  assert.equal(digest.added.length, 1);
  assert.equal(digest.resolved.length, 1);
  assert.match(renderBriefMarkdown(digest), /New since last run: 1/);

  const dir = await project({ 'README.md': '# ok\n' });
  await recordTrend(dir, [f2], digest);
  assert.match(await readFile(path.join(dir, '.archsutra', 'history.jsonl'), 'utf8'), /"added":1/);
  assert.equal(run(['brief', dir, '--dry-run']).status, 0);
});

test('OpenVEX generator emits affected, not_affected, and under_investigation statements', () => {
  const m1 = { pkg: { ecosystem: 'npm', name: 'lodash', version: '4.17.15', purl: 'pkg:npm/lodash@4.17.15', file: 'package-lock.json' }, advisory: { id: 'GHSA-1', ecosystem: 'npm', package: 'lodash', affected: [] }, cves: ['CVE-2021-23337'], kev: true };
  const m2 = { pkg: { ecosystem: 'npm', name: 'unused', version: '1.0.0', purl: 'pkg:npm/unused@1.0.0', file: 'package-lock.json' }, advisory: { id: 'GHSA-2', ecosystem: 'npm', package: 'unused', affected: [] }, cves: [], kev: false };
  const m3 = { pkg: { ecosystem: 'PyPI', name: 'flask', version: '1.0', purl: 'pkg:pypi/flask@1.0', file: 'requirements.txt' }, advisory: { id: 'PYSEC-1', ecosystem: 'PyPI', package: 'flask', affected: [] }, cves: [], kev: false };
  const hints = new Map([['pkg:npm/lodash@4.17.15', 'imported'], ['pkg:npm/unused@1.0.0', 'not-seen'], ['pkg:pypi/flask@1.0', 'unknown']]);
  const doc = buildOpenVex('demo', [m1, m2, m3], hints, NOW);
  assert.equal(doc['@context'], 'https://openvex.dev/ns/v0.2.0');
  assert.deepEqual(doc.statements.map((s) => s.status), ['affected', 'not_affected', 'under_investigation']);
});

test('ask answers questions offline from findings, packages, and stack', async () => {
  const ans = answerQuestion('lodash nodejs', {
    findings: [],
    pkgs: [{ ecosystem: 'npm', name: 'lodash', version: '4.17.21', purl: 'pkg:npm/lodash@4.17.21', file: 'package-lock.json' }],
    stack: [{ product: 'nodejs', version: '22', kind: 'runtime', path: 'Dockerfile', line: 1, exact: true, purl: 'pkg:generic/nodejs@22' }],
  });
  assert.equal(ans.matchedPackages.length, 1);
  assert.equal(ans.matchedStack.length, 1);

  const dir = await project({ 'Dockerfile': 'FROM node:22\n', 'README.md': '# ok\n' });
  const cli = run(['ask', 'nodejs', '--target', dir, '--json']);
  assert.equal(cli.status, 0, cli.stderr);
  assert.equal(JSON.parse(cli.stdout).matchedStack.length, 1);
});
