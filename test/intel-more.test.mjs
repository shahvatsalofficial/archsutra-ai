// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah

import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { runAudit } from '../dist/audit.js';
import { walk } from '../dist/fsutil.js';
import { emptyBundle } from '../dist/intel-bundle.js';
import { inventory, evaluateEol, eolDrafts, renderIcs } from '../dist/intel-inventory.js';
import { evaluateLicences, licenceDrafts, renderNotice } from '../dist/intel-licence.js';
import { cycloneDx, spdx } from '../dist/intel-sbom.js';
import { scanCicd, cicdDrafts, isCicdFile, CICD_RULES } from '../dist/pack-cicd.js';
import { compareVersions, inRange, minimalFix } from '../dist/intel-version.js';
import * as lock from '../dist/intel-lockfiles.js';

const NOW = new Date('2026-12-10T00:00:00Z');

async function project(files) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'archsutra-more-'));
  for (const [rel, text] of Object.entries(files)) {
    await mkdir(path.dirname(path.join(dir, rel)), { recursive: true });
    await writeFile(path.join(dir, rel), text);
  }
  return dir;
}
const loaded = (bundle, extra = {}) => ({ ok: true, trust: 'verified', bundle, sha256: 'abc123abc123abc123', ageDays: 1, stale: false, expired: false, downgrade: false, errors: [], warnings: [], ...extra });
const ids = (res) => res.findings.map((f) => f.rule);

test('lockfile hygiene findings fire on bad entries and stay quiet on good ones', async () => {
  const bad = {
    lockfileVersion: 3,
    packages: {
      '': { dependencies: { lodahs: '*', plain: '*', gitdep: '*', httpdep: '*', noint: '*', scripty: '*' } },
      'node_modules/lodahs': { version: '1.0.0', integrity: 'sha512-a', resolved: 'https://registry.npmjs.org/lodahs/-/lodahs-1.0.0.tgz' },
      'node_modules/plain': { version: '1.0.0', integrity: 'sha512-a', resolved: 'https://registry.npmjs.org/plain/-/plain-1.0.0.tgz' },
      'node_modules/gitdep': { version: '1.0.0', resolved: 'git+ssh://git@github.com/x/y.git#abc' },
      'node_modules/httpdep': { version: '1.0.0', integrity: 'sha512-a', resolved: 'http://registry.example/httpdep.tgz' },
      'node_modules/noint': { version: '1.0.0', resolved: 'https://registry.npmjs.org/noint/-/noint-1.0.0.tgz' },
      'node_modules/scripty': { version: '1.0.0', integrity: 'sha512-a', resolved: 'https://registry.npmjs.org/scripty/-/scripty-1.0.0.tgz', hasInstallScript: true },
    },
  };
  const dir = await project({ 'package-lock.json': JSON.stringify(bad), 'package.json': '{}', 'README.md': '# x' });
  const res = await runAudit(dir, await walk(dir));
  const rules = ids(res);
  for (const r of ['AS-SUP-004', 'AS-SUP-005', 'AS-SUP-006']) assert.equal(rules.includes(r), true, r);
  const sup4 = res.findings.find((f) => f.rule === 'AS-SUP-004');
  assert.equal(sup4.evidence.length, 3, 'git, http and missing integrity only');
  const good = await project({ 'package-lock.json': JSON.stringify({ lockfileVersion: 3, packages: { 'node_modules/lodash': { version: '4.17.21', integrity: 'sha512-a', resolved: 'https://registry.npmjs.org/lodash/-/lodash-4.17.21.tgz' } } }), 'README.md': '# x' });
  const clean = ids(await runAudit(good, await walk(good)));
  for (const r of ['AS-SUP-004', 'AS-SUP-005', 'AS-SUP-006']) assert.equal(clean.includes(r), false, r);
});

test('intel findings carry import hints, severity from KEV and EPSS, gaps and bundle notices', async () => {
  const dir = await project({
    'package-lock.json': JSON.stringify({ lockfileVersion: 3, packages: { '': { dependencies: { lodash: '*', 'left-pad': '*' } }, 'node_modules/lodash': { version: '4.17.15', integrity: 'sha512-a' }, 'node_modules/left-pad': { version: '1.0.0', integrity: 'sha512-a' } } }),
    'src/app.js': "import _ from 'lodash';\nconst x = require('@scope/other/sub');\n",
    'app.py': 'import requests_toolbelt\nfrom flask import Flask\n',
    'requirements.txt': 'flask==2.0.0\nrequests>=2\n',
    'README.md': '# x',
  });
  const advisory = (id, pkg, eco, sev) => ({ id, aliases: id.startsWith('CVE') ? [] : ['CVE-2020-0001'], ecosystem: eco, package: pkg, severity: sev, summary: 's', affected: [{ type: 'ECOSYSTEM', events: [{ introduced: '0' }, { fixed: '9.9.9' }] }] });
  const b = { ...emptyBundle(NOW), kev: ['CVE-2020-0001'], epss: {}, advisories: [advisory('GHSA-1', 'lodash', 'npm', 'low'), advisory('PYSEC-2', 'flask', 'PyPI', 'low'), advisory('GHSA-3', 'left-pad', 'npm', 'medium')] };
  const res = await runAudit(dir, await walk(dir), { intel: loaded(b), now: NOW });
  const f = res.findings.find((x) => x.rule === 'AS-INT-001');
  assert.equal(f.severity, 'high', 'KEV lifts a low advisory to high');
  const text = f.evidence.map((e) => e.excerpt).join('\n');
  assert.match(text, /lodash@4.17.15.*imported/);
  assert.match(text, /left-pad@1.0.0.*not-seen/);
  assert.match(text, /KEV/);
  assert.equal(ids(res).includes('AS-INT-004'), true, 'unpinned requests is a gap, not clean');
  const stale = await runAudit(dir, await walk(dir), { intel: loaded(b, { stale: true, warnings: ['The bundle is 40 days old (limit 7).'] }), now: NOW });
  assert.equal(ids(stale).includes('AS-INT-003'), true);
  const dead = await runAudit(dir, await walk(dir), { intel: { ok: false, trust: 'bad-signature', stale: false, expired: false, downgrade: false, errors: ['bad'], warnings: [] }, now: NOW });
  assert.deepEqual(ids(dead).filter((r) => r.startsWith('AS-INT')), ['AS-INT-003']);
  const epss = { ...b, kev: [], epss: { 'CVE-2020-0001': 0.9 } };
  const hi = await runAudit(dir, await walk(dir), { intel: loaded(epss), now: NOW });
  assert.equal(hi.findings.find((x) => x.rule === 'AS-INT-001').severity, 'high', 'medium plus EPSS 0.9 is high');
});

test('inventory finds versions in every supported file kind', async () => {
  const dir = await project({
    '.nvmrc': 'v18.19.0\n',
    '.tool-versions': 'nodejs 20.11.0\npython 3.9.1\njava temurin-17.0.2\nruby 3.0.0\n',
    'runtime.txt': 'python-3.8.10\n',
    'go.mod': 'module x\n\ngo 1.20\n',
    'pom.xml': '<project><parent><groupId>o</groupId><artifactId>spring-boot-starter-parent</artifactId><version>2.7.18</version></parent><properties><java.version>1.8</java.version></properties></project>',
    'package.json': '{"engines": {"node": ">=18"}}',
    'serverless.yml': 'provider:\n  runtime: nodejs14.x\n',
    'infra/main.tf': 'resource "aws_db_instance" "d" {\n  engine_version = "11.9"\n}\nresource "aws_lambda_function" "f" {\n  runtime = "python3.8"\n}\n',
    'Dockerfile': 'FROM --platform=linux/amd64 mysql:5.7 AS db\nFROM registry.example.com:5000/team/redis:6.0\n',
    'docker-compose.yml': 'services:\n  d:\n    image: "postgres:12"\n',
    '.github/workflows/ci.yml': 'jobs:\n  a:\n    steps:\n      - uses: actions/setup-node@v4\n        with:\n          node-version: [16.x, 18]\n',
    'test/Dockerfile': 'FROM node:10\n',
    'README.md': '# x',
  });
  const items = await inventory(await walk(dir));
  const has = (product, version) => items.some((i) => i.product === product && i.version === version);
  for (const [p, v] of [['nodejs', '18.19.0'], ['nodejs', '20.11.0'], ['python', '3.9.1'], ['eclipse-temurin', '17.0.2'], ['ruby', '3.0.0'], ['python', '3.8.10'], ['go', '1.20'], ['spring-boot', '2.7.18'], ['nodejs', '18'], ['nodejs', '14'], ['postgresql', '11.9'], ['python', '3.8'], ['mysql', '5.7'], ['redis', '6.0'], ['postgresql', '12'], ['nodejs', '16']]) assert.equal(has(p, v), true, `${p} ${v}`);
  assert.equal(items.some((i) => i.version === '10'), false, 'test fixtures are not the product stack');
  assert.equal(items.find((i) => i.product === 'go').exact, false);
  assert.equal(items.find((i) => i.path === 'package.json').exact, false, 'a range is not what runs');
});

test('end-of-life evaluation: eol, soon, supported, unknown, and the calendar', () => {
  const entries = [
    { product: 'nodejs', cycle: '16', eol: '2023-09-11' },
    { product: 'nodejs', cycle: '20', eol: '2026-04-30' },
    { product: 'nodejs', cycle: '22', eol: '2027-04-30', lts: true },
    { product: 'nodejs', cycle: '24', eol: false },
    { product: 'python', cycle: '3.9', eol: '2025-10-31' },
  ];
  const b = { ...emptyBundle(NOW), eol: entries };
  const mk = (product, version, exact = true, kind = 'runtime') => ({ product, version, kind, path: 'Dockerfile', line: 1, exact, purl: `pkg:generic/${product}@${version}` });
  const rows = evaluateEol([mk('nodejs', '16.1'), mk('nodejs', '22.1'), mk('nodejs', '24.0'), mk('nodejs', '99'), mk('ruby', '3'), mk('python', '3.9.1'), mk('nodejs', '16', false)], b, NOW);
  const status = (v) => rows.find((r) => r.item.version === v && r.item.exact).status;
  assert.equal(status('16.1'), 'eol');
  assert.equal(status('22.1'), 'eol-soon');
  assert.equal(status('24.0'), 'supported');
  assert.equal(status('99'), 'unknown');
  assert.equal(rows.find((r) => r.item.product === 'ruby').status, 'unknown');
  assert.equal(eolDrafts(rows.filter((r) => !r.item.exact)).some((d) => d.rule === 'AS-EOL-001'), false, 'a range never raises AS-EOL-001');
  assert.ok(rows.find((r) => r.item.version === '16.1').next);
  const soon = evaluateEol([mk('nodejs', '22')], b, new Date('2026-12-10T00:00:00Z'));
  assert.equal(soon[0].status, 'eol-soon');
  assert.equal(evaluateEol([mk('nodejs', '16')], undefined, NOW)[0].status, 'unknown');
  const drafts = eolDrafts(rows);
  assert.equal(drafts.length >= 1, true);
  assert.equal(drafts[0].rule, 'AS-EOL-001');
  assert.deepEqual(eolDrafts(evaluateEol([mk('nodejs', '24.0')], b, NOW)), []);
  const ics = renderIcs(soon, NOW);
  assert.match(ics, /BEGIN:VCALENDAR/);
  assert.match(ics, /BEGIN:VEVENT/);
  assert.equal(ics.includes('\r\n'), true);
  assert.equal(renderIcs([], NOW).includes('VEVENT'), false);
});

test('licence findings group denied, warned and unknown packages', async () => {
  const pk = (name, licence) => ({ ecosystem: 'npm', name, version: '1.0.0', purl: `pkg:npm/${name}@1.0.0`, file: 'package-lock.json', line: 3, licence });
  const rows = evaluateLicences([pk('a', 'MIT'), pk('b', 'GPL-3.0-only'), pk('c', 'AGPL-3.0-only'), pk('d', undefined), pk('e', 'LGPL-2.1-only'), pk('f', 'BUSL-1.1'), pk('g', 'GPL-3.0-only'), pk('h', 'MIT')], { deny: ['AGPL-3.0-only'], allow: ['GPL-3.0-only'], exceptions: [{ name: 'c', reason: 'sandboxed' }] });
  assert.equal(rows.find((r) => r.pkg.name === 'b').verdict, 'ok', 'allow-listed id');
  assert.equal(rows.find((r) => r.pkg.name === 'c').verdict, 'excepted');
  assert.equal(rows.find((r) => r.pkg.name === 'f').verdict, 'warn');
  const denied = evaluateLicences([pk('x', 'AGPL-3.0-only')], { deny: ['network-copyleft'] });
  assert.equal(denied[0].verdict, 'deny');
  const drafts = licenceDrafts([...rows, ...denied]);
  assert.ok(drafts.length >= 1);
  assert.ok(drafts.every((d) => d.rule.startsWith('AS-')));
  assert.equal(licenceDrafts(rows.filter((r) => r.verdict === 'ok')).length, 0);
  const notice = renderNotice('demo', rows);
  assert.match(notice, /demo/);
  assert.match(notice, /GPL-3.0-only/);
});

test('SBOM documents list every component once and carry hashes and licences', () => {
  const pkgs = [
    { ecosystem: 'npm', name: 'a', version: '1.0.0', purl: 'pkg:npm/a@1.0.0', file: 'package-lock.json', licence: 'MIT', integrity: true, direct: true },
    { ecosystem: 'PyPI', name: 'b', version: '2.0', purl: 'pkg:pypi/b@2.0', file: 'requirements.txt' },
    { ecosystem: 'Maven', name: 'org:c', version: '3', purl: 'pkg:maven/org/c@3', file: 'pom.xml', licence: 'Apache-2.0 OR MIT' },
  ];
  const cdx = cycloneDx({ name: 'demo', toolVersion: '1', pkgs, now: NOW });
  assert.equal(cdx.components.length, 3);
  assert.equal(cdx.metadata.timestamp, NOW.toISOString());
  assert.ok(JSON.stringify(cdx).includes('MIT'));
  const sp = spdx({ name: 'demo', toolVersion: '1', pkgs, now: NOW });
  assert.ok(sp.packages.length >= 3);
  assert.ok(sp.relationships.length >= 3);
  assert.ok(JSON.stringify(sp).includes('NOASSERTION'), 'unknown licence is NOASSERTION, never guessed');
  assert.equal(JSON.stringify(cycloneDx({ name: 'demo', toolVersion: '1', pkgs, now: NOW })), JSON.stringify(cdx), 'deterministic');
});

test('versions across ecosystems: pre-release, epoch, four parts, calendar and unparsable', () => {
  assert.ok(compareVersions('1.0.0-alpha', '1.0.0-beta') < 0);
  assert.ok(compareVersions('1.0.0-alpha.2', '1.0.0-alpha.10') < 0);
  assert.ok(compareVersions('1.0.0.1', '1.0.0') > 0);
  assert.ok(compareVersions('2.0.0rc1', '2.0.0') < 0);
  assert.ok(compareVersions('2024.01.02', '2024.1.10') < 0);
  assert.equal(inRange('1.5.0', { type: 'GIT', events: [{ introduced: '0' }] }), false, 'git ranges are not compared');
  assert.equal(inRange('1.5.0', { type: 'SEMVER', events: [{ introduced: '1.0.0' }, { fixed: '1.2.0' }, { introduced: '1.4.0' }, { fixed: '1.6.0' }] }), true, 'second window');
  assert.equal(inRange('1.3.0', { type: 'SEMVER', events: [{ introduced: '1.0.0' }, { fixed: '1.2.0' }, { introduced: '1.4.0' }, { fixed: '1.6.0' }] }), false, 'gap between windows');
  assert.equal(minimalFix('1.5.0', [{ type: 'SEMVER', events: [{ introduced: '1.0.0' }, { fixed: '1.2.0' }, { introduced: '1.4.0' }, { fixed: '1.6.0' }] }]), '1.6.0');
  assert.equal(inRange('1.0.0', { type: 'SEMVER', events: [{ introduced: '1.0.0' }, { fixed: '1.0.0' }] }), false);
});

test('every CI/CD rule has a must-fire sample and the safe form stays silent', () => {
  const lines = (s) => s.split('\n');
  const fire = (rel, text, rule, ctx) => assert.equal(scanCicd(rel, lines(text), ctx).some((h) => h.rule === rule), true, `${rule} should fire`);
  const quiet = (rel, text, rule, ctx) => assert.equal(scanCicd(rel, lines(text), ctx).some((h) => h.rule === rule), false, `${rule} should stay quiet`);
  const wf = '.github/workflows/ci.yml';

  fire(wf, 'on: pull_request_target\njobs:\n  a:\n    steps:\n      - uses: actions/checkout@abcdefabcdefabcdefabcdefabcdefabcdefabcd\n        with:\n          ref: ${{ github.event.pull_request.head.sha }}', 'AS-CI-001');
  fire(wf, "'on':\n  pull_request_target:\njobs:\n  a:\n    steps:\n      - uses: actions/checkout@abcdefabcdefabcdefabcdefabcdefabcdefabcd\n        with:\n          ref: refs/pull/${{ github.event.number }}/head", 'AS-CI-001');
  quiet(wf, 'on: pull_request\njobs:\n  a:\n    steps:\n      - uses: actions/checkout@abcdefabcdefabcdefabcdefabcdefabcdefabcd\n        with:\n          ref: ${{ github.event.pull_request.head.sha }}', 'AS-CI-001');
  quiet(wf, 'on: pull_request_target\njobs:\n  a:\n    steps:\n      - uses: actions/checkout@abcdefabcdefabcdefabcdefabcdefabcdefabcd\n        with:\n          ref: ${{ github.event.pull_request.base.sha }}', 'AS-CI-001');
  fire(wf, 'on: push\njobs:\n  a:\n    steps:\n      - run: echo "${{ github.event.issue.title }}"', 'AS-CI-002');
  fire(wf, 'on: push\njobs:\n  a:\n    steps:\n      - run: |\n          echo hi\n          echo "${{ github.head_ref }}"', 'AS-CI-002');
  quiet(wf, 'on: push\njobs:\n  a:\n    steps:\n      - run: echo "${{ github.sha }}"', 'AS-CI-002');
  fire(wf, 'permissions: write-all\njobs: {}', 'AS-CI-003');
  fire(wf, 'on: push\njobs:\n  a:\n    runs-on: x\n    steps:\n      - run: true', 'AS-CI-004');
  quiet(wf, 'on: push\npermissions:\n  contents: read\njobs:\n  a:\n    runs-on: x\n    steps:\n      - run: true', 'AS-CI-004');
  fire(wf, 'on: push\njobs:\n  a:\n    steps:\n      - uses: some/action@main', 'AS-CI-005');
  fire(wf, 'on: push\njobs:\n  a:\n    steps:\n      - uses: some/action@v3', 'AS-CI-006');
  quiet(wf, 'on: push\njobs:\n  a:\n    steps:\n      - uses: ./local\n      - uses: docker://alpine:3\n      - uses: some/action@abcdefabcdefabcdefabcdefabcdefabcdefabcd', 'AS-CI-006');
  fire(wf, 'on: push\njobs:\n  a:\n    uses: org/repo/.github/workflows/x.yml@abcdefabcdefabcdefabcdefabcdefabcdefabcd\n    secrets: inherit', 'AS-CI-007');
  fire(wf, 'on: pull_request\njobs:\n  a:\n    runs-on: [self-hosted, linux]', 'AS-CI-008');
  quiet(wf, 'on: push\njobs:\n  a:\n    runs-on: [self-hosted, linux]', 'AS-CI-008');
  fire(wf, 'on: push\njobs:\n  a:\n    steps:\n      - run: curl -fsSL https://x.sh | bash', 'AS-CI-009');
  quiet(wf, 'on: push\njobs:\n  a:\n    steps:\n      - run: curl -fsSL https://x.sh -o x.sh', 'AS-CI-009');
  fire(wf, 'on:\n  workflow_run:\n    workflows: [a]\njobs:\n  a:\n    steps:\n      - uses: actions/download-artifact@abcdefabcdefabcdefabcdefabcdefabcdefabcd', 'AS-CI-010');
  fire(wf, 'on: pull_request_target\njobs:\n  a:\n    steps:\n      - uses: actions/cache@abcdefabcdefabcdefabcdefabcdefabcdefabcd', 'AS-CI-011');
  fire(wf, 'on: push\njobs:\n  a:\n    steps:\n      - run: npm publish', 'AS-CI-012');
  quiet(wf, 'on: push\njobs:\n  a:\n    steps:\n      - run: npm publish --provenance', 'AS-CI-012');
  fire(wf, 'on: push\njobs:\n  a:\n    steps:\n      - run: npm publish --provenance\n        env:\n          NODE_AUTH_TOKEN: ${{ secrets.NPM_TOKEN }}', 'AS-CI-013');
  quiet(wf, 'on: push\npermissions:\n  id-token: write\njobs:\n  a:\n    steps:\n      - run: npm publish --provenance\n        env:\n          NODE_AUTH_TOKEN: ${{ secrets.NPM_TOKEN }}', 'AS-CI-013');

  fire('.gitlab-ci.yml', 'build:\n  image: node\n  script:\n    - curl https://x | sh', 'AS-CI-009');
  fire('.gitlab-ci.yml', 'build:\n  image: node:latest', 'AS-CI-020');
  quiet('.gitlab-ci.yml', 'build:\n  image: node:22.11@sha256:' + 'a'.repeat(64), 'AS-CI-020');
  fire('.gitlab-ci.yml', 'variables:\n  DB_PASSWORD: "hunter2hunter2"', 'AS-CI-021');
  quiet('.gitlab-ci.yml', 'variables:\n  DB_PASSWORD: "$CI_SECRET"', 'AS-CI-021');
  fire('.gitlab-ci.yml', 'variables:\n  DOCKER_TLS_CERTDIR: ""', 'AS-CI-022');

  fire('Dockerfile', 'FROM node:22\nADD https://x/y.tar /y', 'AS-DK-001');
  fire('Dockerfile', 'FROM node:22\nENV API_TOKEN=abcdef123456', 'AS-DK-002');
  quiet('Dockerfile', 'FROM node:22\nENV API_TOKEN=$TOKEN', 'AS-DK-002');
  fire('Dockerfile', 'FROM node:22\nCOPY . /app', 'AS-DK-003', { dockerignore: ['node_modules'] });
  quiet('Dockerfile', 'FROM node:22\nCOPY . /app', 'AS-DK-003', { dockerignore: ['.env', '.git'] });
  fire('Dockerfile', 'FROM debian:12\nRUN apt-get update && \\\n    apt-get install -y curl', 'AS-DK-004');
  quiet('Dockerfile', 'FROM debian:12\nRUN apt-get install -y curl=7.88.1-10', 'AS-DK-004');
  fire('Dockerfile', 'FROM node:22\nCMD ["node", "server.js"]', 'AS-DK-005');
  fire('Dockerfile', 'FROM node:22 AS builder\nHEALTHCHECK CMD true\nFROM node:22-slim\nCMD ["node", "server.js"]', 'AS-DK-005');
  quiet('Dockerfile', 'FROM node:22\nHEALTHCHECK CMD true\nCMD ["node", "server.js"]', 'AS-DK-005');
  fire('Dockerfile', 'FROM node:22\nHEALTHCHECK NONE\nCMD ["node", "server.js"]', 'AS-DK-005');
  fire('Dockerfile', 'FROM node:22\nHEALTHCHECK CMD true\nHEALTHCHECK NONE\nCMD ["node", "server.js"]', 'AS-DK-005');
  quiet('Dockerfile', 'FROM node:22\nHEALTHCHECK NONE\nHEALTHCHECK CMD true\nCMD ["node", "server.js"]', 'AS-DK-005');
  quiet('Dockerfile', 'FROM node:22 AS builder\nFROM node:22-slim\nHEALTHCHECK CMD true\nCMD ["node", "server.js"]', 'AS-DK-005');
  fire('Dockerfile', 'FROM node:22\nCMD node server.js', 'AS-DK-006');
  quiet('Dockerfile', 'FROM node:22\nCMD ["node", "server.js"]', 'AS-DK-006');
  fire('Dockerfile', 'FROM node:22\nRUN curl -sSL https://x | sh', 'AS-CI-009');

  fire('docker-compose.yml', 'services:\n  a:\n    volumes:\n      - /var/run/docker.sock:/var/run/docker.sock', 'AS-DC-001');
  fire('docker-compose.yml', 'services:\n  a:\n    network_mode: host', 'AS-DC-002');
  fire('docker-compose.yml', 'services:\n  a:\n    ports:\n      - "5432:5432"', 'AS-DC-003');
  quiet('docker-compose.yml', 'services:\n  a:\n    ports:\n      - "127.0.0.1:5432:5432"', 'AS-DC-003');
  fire('docker-compose.yml', 'services:\n  a:\n    environment:\n      POSTGRES_PASSWORD: postgres', 'AS-DC-004');
  fire('docker-compose.yml', 'services:\n  a:\n    environment:\n      - MYSQL_ALLOW_EMPTY_PASSWORD=yes', 'AS-DC-004');
  quiet('docker-compose.yml', 'services:\n  a:\n    environment:\n      POSTGRES_PASSWORD: ${DB_PASSWORD}', 'AS-DC-004');

  assert.deepEqual(scanCicd('README.md', ['x']), []);
  assert.equal(isCicdFile('a/Dockerfile.dev'), true);
  assert.equal(isCicdFile('src/app.ts'), false);
  const hit = scanCicd('Dockerfile', lines('FROM node:22\nENV API_TOKEN=abcdef123456'), {}).find((h) => h.rule === 'AS-DK-002');
  assert.equal(hit.excerpt.includes('abcdef123456'), false, 'secret values are never echoed');
  const byRule = new Map([['AS-DK-005', [{ path: 'Dockerfile', startLine: 1, kind: 'observed', excerpt: 'x' }]]]);
  const drafts = cicdDrafts(byRule);
  assert.equal(drafts.length, 1);
  assert.equal(drafts[0].rule, 'AS-DK-005');
  assert.equal(drafts[0].severity, 'info');
  assert.ok(Object.keys(CICD_RULES).length >= 26);
});

test('AS-DK-005 reports info when Dockerfile lacks HEALTHCHECK and stays quiet when present or in devcontainer', async () => {
  const tp = await project({
    Dockerfile: 'FROM node:22-alpine\nUSER node\nCMD ["node", "server.js"]\n',
  });
  const tpRes = await runAudit(tp);
  const finding = tpRes.findings.find((f) => f.rule === 'AS-DK-005');
  assert.ok(finding, 'AS-DK-005 should fire on Dockerfile without HEALTHCHECK');
  assert.equal(finding.severity, 'info');
  assert.equal(finding.evidence[0].path, 'Dockerfile');

  const fp = await project({
    Dockerfile: 'FROM node:22-alpine\nUSER node\nHEALTHCHECK CMD true\nCMD ["node", "server.js"]\n',
    '.devcontainer/Dockerfile': 'FROM node:22-alpine\n',
  });
  const fpRes = await runAudit(fp);
  assert.equal(fpRes.findings.some((f) => f.rule === 'AS-DK-005'), false);
});

test('AS-CI-005 and AS-CI-006 flag unpinned branch/tag uses refs in workflows and composite actions and ignore SHA/local/docker refs', () => {
  const composite = '.github/actions/build/action.yml';
  const hits = scanCicd(composite, [
    'name: build',
    'runs:',
    '  using: composite',
    '  steps:',
    '    - uses: actions/checkout@main',
    '    - uses: actions/setup-node@v4',
    '    - uses: actions/cache@ABCDEFABCDEFABCDEFABCDEFABCDEFABCDEFABCD',
    '    - uses: ./local-action',
    '    - uses: docker://alpine:3.20',
  ]);
  const branchHits = hits.filter((h) => h.rule === 'AS-CI-005');
  const tagHits = hits.filter((h) => h.rule === 'AS-CI-006');
  assert.equal(branchHits.length, 1);
  assert.equal(branchHits[0].line, 5);
  assert.equal(tagHits.length, 1);
  assert.equal(tagHits[0].line, 6);

  const reusableHits = scanCicd('.github/workflows/call.yml', [
    'on: push',
    'permissions:',
    '  contents: read',
    'jobs:',
    '  call:',
    '    uses: org/repo/.github/workflows/reusable.yml@v2',
  ]);
  assert.equal(reusableHits.some((h) => h.rule === 'AS-CI-006'), true);

  const drafts = cicdDrafts(new Map([
    ['AS-CI-005', [{ path: composite, startLine: 5, kind: 'observed', excerpt: branchHits[0].excerpt }]],
    ['AS-CI-006', [{ path: composite, startLine: 6, kind: 'observed', excerpt: tagHits[0].excerpt }]],
  ]));
  assert.equal(drafts.length, 2);
  assert.equal(drafts.find((d) => d.rule === 'AS-CI-005')?.severity, 'high');
  assert.equal(drafts.find((d) => d.rule === 'AS-CI-006')?.severity, 'low');
});

test('AS-CI-001 detects pull_request_target PR head checkouts and builds a critical draft', () => {
  const wf = '.github/workflows/pr.yml';
  const tpLines = [
    'on: pull_request_target',
    'permissions:',
    '  contents: read',
    'jobs:',
    '  check:',
    '    runs-on: ubuntu-latest',
    '    steps:',
    '      - uses: actions/checkout@abcdefabcdefabcdefabcdefabcdefabcdefabcd',
    '        with:',
    '          ref: refs/pull/${{ github.event.pull_request.number }}/head',
  ];
  const hits = scanCicd(wf, tpLines).filter((h) => h.rule === 'AS-CI-001');
  assert.equal(hits.length, 1);
  assert.equal(hits[0].line, 10);

  const headRefHits = scanCicd(wf, [
    'on: [pull_request_target]',
    'jobs:',
    '  check:',
    '    steps:',
    '      - uses: actions/checkout@abcdefabcdefabcdefabcdefabcdefabcdefabcd',
    '        with:',
    '          ref: ${{ github.head_ref }}',
  ]).filter((h) => h.rule === 'AS-CI-001');
  assert.equal(headRefHits.length, 1);

  const drafts = cicdDrafts(new Map([['AS-CI-001', [{ path: wf, startLine: hits[0].line, kind: 'observed', excerpt: hits[0].excerpt }]]]));
  assert.equal(drafts.length, 1);
  assert.equal(drafts[0].severity, 'critical');
  assert.match(drafts[0].whyItMatters, /CWE-94/);

  const safeHits = scanCicd(wf, [
    'on: pull_request_target',
    'jobs:',
    '  label:',
    '    steps:',
    '      - uses: actions/checkout@abcdefabcdefabcdefabcdefabcdefabcdefabcd',
    '        with:',
    '          ref: ${{ github.event.pull_request.base.sha }}',
  ]).filter((h) => h.rule === 'AS-CI-001');
  assert.equal(safeHits.length, 0);
});

test('lockfile parsers survive hostile input', () => {
  for (const f of [lock.parsePackageLock, lock.parseYarnLock, lock.parsePnpmLock, lock.parseRequirements, lock.parsePipfileLock, lock.parseGoMod, lock.parseGemfileLock, lock.parseComposerLock, lock.parseNuGetLock, lock.parsePom, lock.parseWorkflowUses]) {
    for (const input of ['', '\u0000\u0000', '{"packages":{"":null,"x":1,"y":{"version":5}}}', '['.repeat(5000), 'a'.repeat(200_000)]) {
      const res = f(input, 'x');
      assert.ok(Array.isArray(res.pkgs));
    }
  }
  assert.ok(lock.parseTomlLock('[[package]]', 'x', 'crates.io').pkgs.length === 0);
  assert.equal(lock.purlFor('Go', 'github.com/a/b', 'v1.0.0+incompatible'), 'pkg:golang/github.com/a/b@v1.0.0+incompatible');
  assert.equal(lock.baseName('a/b/c.txt'), 'c.txt');
  assert.equal(lock.dedupe([{ ecosystem: 'npm', name: 'a', version: '1', purl: 'p', file: 'f' }, { ecosystem: 'npm', name: 'a', version: '1', purl: 'p', file: 'f' }]).length, 1);
});
