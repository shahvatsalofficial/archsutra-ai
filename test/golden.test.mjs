// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah

import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

import { runAudit } from '../dist/audit.js';
import { findingsJson, renderSarif, renderAuditReport } from '../dist/report.js';
import { renderAuditHtml } from '../dist/html.js';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const GOLDEN = path.join(REPO, 'test', 'golden');
const UPDATE = process.env.UPDATE_GOLDEN === '1';

function canonFindings(raw) {
  const data = typeof raw === 'string' ? JSON.parse(raw) : raw;
  const findings = (data.findings ?? data).map((f) => ({
    rule: f.rule,
    severity: f.severity,
    evidence: (f.evidence ?? []).map((e) => ({
      path: e.path,
      startLine: e.startLine ?? null,
      kind: e.kind,
    })),
  }));
  findings.sort((a, b) => `${a.rule}:${a.evidence[0]?.path}`.localeCompare(`${b.rule}:${b.evidence[0]?.path}`));
  return JSON.stringify({ schemaVersion: data.schemaVersion ?? null, findings }, null, 2) + '\n';
}

function canonSarif(raw) {
  const data = JSON.parse(raw);
  const results = (data.runs?.[0]?.results ?? []).map((r) => ({
    ruleId: r.ruleId,
    level: r.level,
    locations: (r.locations ?? []).map((l) => ({
      uri: l.physicalLocation?.artifactLocation?.uri,
      startLine: l.physicalLocation?.region?.startLine ?? null,
    })),
  }));
  results.sort((a, b) => `${a.ruleId}:${a.locations[0]?.uri}`.localeCompare(`${b.ruleId}:${b.locations[0]?.uri}`));
  return JSON.stringify({ results }, null, 2) + '\n';
}

function canonMarkdown(md) {
  return md
    .replace(/\r\n/g, '\n')
    .replace(/Generated .*$/gm, 'Generated <stamp>')
    .replace(/`[0-9a-f]{64}`/g, '`<sha256>`');
}

function canonHtml(html) {
  return html
    .replace(/\r\n/g, '\n')
    .replace(/Generated [^<]*/g, 'Generated <stamp>')
    .replace(/[0-9a-f]{64}/g, '<sha256>');
}

async function fixture() {
  const dir = await mkdtemp(path.join(tmpdir(), 'archsutra-golden-'));
  await mkdir(path.join(dir, 'src'), { recursive: true });
  await writeFile(path.join(dir, 'README.md'), '# golden\n', 'utf8');
  await writeFile(path.join(dir, 'src', 'a.js'), `${['ev', 'al'].join('')}(userInput);\n`, 'utf8');
  return dir;
}

async function assertGolden(name, body) {
  const file = path.join(GOLDEN, name);
  if (UPDATE) {
    await mkdir(GOLDEN, { recursive: true });
    await writeFile(file, body, 'utf8');
    return;
  }
  const expected = await readFile(file, 'utf8');
  assert.equal(body, expected, `${name} drifted. Re-run with UPDATE_GOLDEN=1 if the change is intentional.`);
}

test('golden snapshots for findings JSON, SARIF, Markdown and HTML', async () => {
  const dir = await fixture();
  try {
    const res = await runAudit(dir);
    await assertGolden('findings.json', canonFindings(findingsJson(res)));
    await assertGolden('findings.sarif.json', canonSarif(JSON.stringify(renderSarif(res))));
    await assertGolden('audit.md', canonMarkdown(renderAuditReport(res)));
    await assertGolden('audit.html', canonHtml(renderAuditHtml(res, { offline: true })));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('golden files are committed and UPDATE_GOLDEN is optional', async () => {
  const listed = spawnSync(process.execPath, ['-e', `import { readdirSync } from 'fs'; console.log(readdirSync(${JSON.stringify(GOLDEN)}).sort().join(','))`], {
    cwd: REPO,
    encoding: 'utf8',
  });
  if (UPDATE) return;
  assert.equal(listed.status, 0, listed.stderr);
  assert.match(listed.stdout, /audit\.html/);
  assert.match(listed.stdout, /audit\.md/);
  assert.match(listed.stdout, /findings\.json/);
  assert.match(listed.stdout, /findings\.sarif\.json/);
});
