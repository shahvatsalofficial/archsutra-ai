// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah

import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { generateKeyPairSync } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { compareVersions, inRange, isParsable, minimalFix } from '../dist/intel-version.js';
import * as lock from '../dist/intel-lockfiles.js';
import { BUNDLE_SCHEMA, emptyBundle, loadBundle, signBundle, validateBundle } from '../dist/intel-bundle.js';
import { matchPackages } from '../dist/intel-match.js';
import { cycloneDx, spdx } from '../dist/intel-sbom.js';
import { classifyExpression, classifyId, evaluateLicences, parsePolicy, renderNotice } from '../dist/intel-licence.js';
import { evaluateEol, renderIcs } from '../dist/intel-inventory.js';
import { buildBundle, osvToAdvisories } from '../dist/intel-sync.js';
import { CICD_RULE_IDS, scanCicd } from '../dist/pack-cicd.js';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CLI = path.join(REPO, 'dist', 'cli.js');
const NOW = new Date('2026-12-10T00:00:00Z');
const run = (args, cwd = REPO, env = process.env) => spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: 'utf8', env });
const tmp = () => mkdtemp(path.join(os.tmpdir(), 'archsutra-intel-'));
const keys = () => {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  return { pub: publicKey.export({ type: 'spki', format: 'pem' }), priv: privateKey.export({ type: 'pkcs8', format: 'pem' }) };
};

const lodashAdvisory = {
  id: 'GHSA-xxxx-yyyy-zzzz', aliases: ['CVE-2021-23337'], ecosystem: 'npm', package: 'lodash', severity: 'high', summary: 'Command injection in template',
  affected: [{ type: 'SEMVER', events: [{ introduced: '0' }, { fixed: '4.17.21' }] }],
};
const bundleWith = (extra = {}) => ({
  ...emptyBundle(NOW, 5),
  expiresAt: '2027-01-10T00:00:00Z',
  sources: [{ id: 'osv', name: 'OSV', licence: 'CC-BY-4.0', url: 'https://osv.dev/' }],
  advisories: [lodashAdvisory],
  kev: ['CVE-2021-23337'],
  epss: { 'CVE-2021-23337': 0.4 },
  eol: [
    { product: 'nodejs', cycle: '16', eol: '2023-09-11' },
    { product: 'nodejs', cycle: '22', eol: '2027-04-30', lts: true },
    { product: 'nodejs', cycle: '24', eol: false },
  ],
  ...extra,
});
const lockText = (deps) => JSON.stringify({
  name: 'probe', version: '1.0.0', lockfileVersion: 3,
  packages: { '': { name: 'probe', version: '1.0.0', dependencies: Object.fromEntries(Object.keys(deps).map((k) => [k, '*'])) },
    ...Object.fromEntries(Object.entries(deps).map(([n, v]) => [`node_modules/${n}`, { version: v, integrity: 'sha512-abc', license: 'MIT' }])) },
});

async function project(files) {
  const dir = await tmp();
  for (const [rel, text] of Object.entries(files)) {
    await mkdir(path.dirname(path.join(dir, rel)), { recursive: true });
    await writeFile(path.join(dir, rel), text);
  }
  return dir;
}

test('version comparison is tolerant and ranges follow OSV events', () => {
  assert.ok(compareVersions('1.2.3', '1.10.0') < 0);
  assert.equal(compareVersions('2.0.0', '2.0.0'), 0);
  assert.ok(compareVersions('1.0.0-rc.1', '1.0.0') < 0);
  assert.ok(compareVersions('v1.2', '1.2.0') === 0);
  assert.equal(isParsable('1.2.3'), true);
  assert.equal(isParsable('not a version at all'), false);
  const r = { type: 'SEMVER', events: [{ introduced: '1.0.0' }, { fixed: '1.4.2' }] };
  assert.equal(inRange('1.4.1', r), true);
  assert.equal(inRange('1.4.2', r), false);
  assert.equal(inRange('0.9.0', r), false);
  assert.equal(inRange('1.0.0', { type: 'SEMVER', events: [{ introduced: '0' }, { last_affected: '1.0.0' }] }), true);
  assert.equal(inRange('1.0.1', { type: 'SEMVER', events: [{ introduced: '0' }, { last_affected: '1.0.0' }] }), false);
  assert.equal(minimalFix('1.1.0', [r]), '1.4.2');
  assert.equal(minimalFix('9.0.0', [r]), undefined);
});

test('lockfile parsers read exact versions and flag what they cannot', () => {
  const npm = lock.parsePackageLock(lockText({ lodash: '4.17.15', '@scope/pkg': '1.0.0' }), 'package-lock.json');
  assert.deepEqual(npm.pkgs.map((p) => p.name).sort(), ['@scope/pkg', 'lodash']);
  assert.equal(npm.pkgs.find((p) => p.name === 'lodash').purl, 'pkg:npm/lodash@4.17.15');
  assert.equal(npm.pkgs.find((p) => p.name === '@scope/pkg').purl, 'pkg:npm/%40scope/pkg@1.0.0');
  assert.deepEqual(lock.parsePackageLock('{not json', 'package-lock.json').pkgs, []);

  const req = lock.parseRequirements('Django==3.2.1\nflask>=2.0\n# c\n-r other.txt\nRequests==2.0.0 --hash=sha256:aa\n', 'requirements.txt');
  assert.deepEqual(req.pkgs.map((p) => `${p.name}@${p.version}`), ['Django@3.2.1', 'Requests@2.0.0']);
  assert.equal(req.unresolved.some((u) => u.name === 'flask'), true);

  const go = lock.parseGoMod('module x\n\nrequire (\n\tgithub.com/pkg/errors v0.8.0\n\tgolang.org/x/text v0.3.0 // indirect\n)\nrequire github.com/a/b v1.0.0\n', 'go.mod');
  assert.equal(go.pkgs.length, 3);

  const cargo = lock.parseTomlLock('[[package]]\nname = "serde"\nversion = "1.0.0"\nsource = "registry+https://github.com/rust-lang/crates.io-index"\n\n[[package]]\nname = "rand"\nversion = "0.7.0"\nsource = "registry+https://github.com/rust-lang/crates.io-index"\n\n[[package]]\nname = "probe"\nversion = "0.1.0"\n', 'Cargo.lock', 'crates.io');
  assert.deepEqual(cargo.pkgs.map((p) => p.name), ['serde', 'rand']);

  const comp = lock.parseComposerLock(JSON.stringify({ packages: [{ name: 'monolog/monolog', version: 'v2.0.0', license: ['MIT'] }], 'packages-dev': [{ name: 'phpunit/phpunit', version: '9.0.0' }] }), 'composer.lock');
  assert.equal(comp.pkgs.length, 2);
  assert.equal(comp.pkgs[0].licence, 'MIT');

  const yarn = lock.parseYarnLock('# yarn lockfile v1\n\nleft-pad@^1.0.0:\n  version "1.3.0"\n  resolved "https://registry.yarnpkg.com/left-pad/-/left-pad-1.3.0.tgz#abc"\n', 'yarn.lock');
  assert.equal(yarn.pkgs[0].version, '1.3.0');

  const pnpm = lock.parsePnpmLock("lockfileVersion: '9.0'\npackages:\n  /ms@2.1.2:\n    resolution: {integrity: sha512-x}\n  ms@2.1.3:\n    resolution: {integrity: sha512-y}\n", 'pnpm-lock.yaml');
  assert.ok(pnpm.pkgs.length >= 1);

  const gem = lock.parseGemfileLock('GEM\n  remote: https://rubygems.org/\n  specs:\n    rack (2.0.0)\n    rails (5.0.0)\n      rack (>= 2.0)\n\nDEPENDENCIES\n  rails\n', 'Gemfile.lock');
  assert.deepEqual(gem.pkgs.map((p) => p.name).sort(), ['rack', 'rails']);

  const pom = lock.parsePom('<project><dependencies><dependency><groupId>org.x</groupId><artifactId>y</artifactId><version>1.0</version></dependency><dependency><groupId>a</groupId><artifactId>b</artifactId><version>${v}</version></dependency></dependencies></project>', 'pom.xml');
  assert.equal(pom.pkgs.length, 1);
  assert.equal(pom.unresolved.length, 1);

  const wf = lock.parseWorkflowUses('jobs:\n  a:\n    steps:\n      - uses: actions/checkout@v4\n      - uses: ./local\n', '.github/workflows/ci.yml');
  assert.equal(wf.pkgs.some((p) => p.name === 'actions/checkout'), true);

  const pipenv = lock.parsePipfileLock(JSON.stringify({ default: { requests: { version: '==2.0.0' } }, develop: {} }), 'Pipfile.lock');
  assert.equal(pipenv.pkgs[0].version, '2.0.0');
  const nuget = lock.parseNuGetLock(JSON.stringify({ dependencies: { 'net8.0': { 'Newtonsoft.Json': { type: 'Direct', resolved: '12.0.1' } } } }), 'packages.lock.json');
  assert.equal(nuget.pkgs[0].name, 'Newtonsoft.Json');
  assert.equal(lock.parseDependencyFile('src/package-lock.json', lockText({ a: '1.0.0' })).pkgs.length, 1);
  assert.equal(lock.parseDependencyFile('README.md', 'x').pkgs.length, 0);
});

test('bundle validation rejects malformed input and loadBundle enforces trust, age, expiry and replay', async () => {
  assert.equal(validateBundle(null).ok, false);
  assert.equal(validateBundle({ ...bundleWith(), schema: 'x' }).ok, false);
  assert.equal(validateBundle({ ...bundleWith(), epss: { 'CVE-1-1': 7 } }).ok, false);
  assert.equal(validateBundle({ ...bundleWith(), advisories: [{ id: 'x' }] }).ok, false);
  assert.equal(validateBundle({ ...bundleWith(), advisories: [{ ...lodashAdvisory, severity: 'bogus' }] }).ok, false);
  assert.equal(validateBundle({ ...bundleWith(), eol: [{ product: 'a', cycle: '1', eol: 'nope' }] }).ok, false);
  assert.equal(validateBundle({ ...bundleWith(), kev: [3] }).ok, false);
  assert.equal(validateBundle({ ...bundleWith(), sources: [{ id: 'a' }] }).ok, false);
  assert.equal(validateBundle({ ...bundleWith(), sequence: -1 }).ok, false);
  assert.equal(validateBundle(bundleWith()).ok, true);
  assert.equal(BUNDLE_SCHEMA, 'archsutra-intel/1');

  const dir = await tmp();
  const plain = path.join(dir, 'b.json');
  await writeFile(plain, JSON.stringify(bundleWith()));
  const ok = await loadBundle(plain, { now: NOW });
  assert.equal(ok.ok, true);
  assert.equal(ok.trust, 'unsigned');
  assert.match(ok.warnings.join(' '), /not signed/);
  assert.equal((await loadBundle(plain, { now: new Date('2026-12-30T00:00:00Z') })).stale, true);
  const expired = await loadBundle(plain, { now: new Date('2027-02-01T00:00:00Z') });
  assert.equal(expired.ok, false);
  assert.equal(expired.expired, true);
  const down = await loadBundle(plain, { now: NOW, minSequence: 6 });
  assert.equal(down.ok, false);
  assert.equal(down.downgrade, true);
  assert.equal((await loadBundle(plain, { now: new Date('2026-01-01T00:00:00Z') })).ok, false, 'future createdAt');
  assert.equal((await loadBundle(path.join(dir, 'missing.json'))).ok, false);
  assert.equal((await loadBundle(dir)).ok, false);
  const trunc = path.join(dir, 't.json');
  await writeFile(trunc, '{"schema":');
  assert.match((await loadBundle(trunc)).errors[0], /not valid JSON/);
  const bad = path.join(dir, 'bad.json');
  await writeFile(bad, JSON.stringify({ schema: 'archsutra-intel/1' }));
  assert.equal((await loadBundle(bad)).ok, false);

  const { pub, priv } = keys();
  const env = signBundle(bundleWith(), priv);
  const signed = path.join(dir, 's.json');
  await writeFile(signed, JSON.stringify(env));
  assert.equal((await loadBundle(signed, { now: NOW })).trust, 'needs-key');
  const good = await loadBundle(signed, { now: NOW, publicKeyPem: pub });
  assert.equal(good.ok, true);
  assert.equal(good.trust, 'verified');
  assert.equal((await loadBundle(signed, { now: NOW, publicKeyPem: keys().pub })).trust, 'bad-signature');
  const tampered = { ...env, payload: Buffer.from(JSON.stringify(bundleWith({ advisories: [] }))).toString('base64') };
  const tpath = path.join(dir, 'tam.json');
  await writeFile(tpath, JSON.stringify(tampered));
  assert.equal((await loadBundle(tpath, { now: NOW, publicKeyPem: pub })).trust, 'bad-signature');
  const wrongType = path.join(dir, 'wt.json');
  await writeFile(wrongType, JSON.stringify({ ...env, payloadType: 'text/plain' }));
  assert.equal((await loadBundle(wrongType, { now: NOW, publicKeyPem: pub })).trust, 'bad-signature');
});

test('matching: affected, fixed, aliases, KEV, malicious and unknown versions', () => {
  const pkgs = [
    { ecosystem: 'npm', name: 'lodash', version: '4.17.15', purl: 'x', file: 'package-lock.json' },
    { ecosystem: 'npm', name: 'lodash', version: '4.17.21', purl: 'x', file: 'package-lock.json' },
    { ecosystem: 'npm', name: 'other', version: '3.0.0', purl: 'x', file: 'package-lock.json' },
    { ecosystem: 'npm', name: 'third', version: 'weird!!', purl: 'x', file: 'package-lock.json' },
  ];
  const b = bundleWith({ advisories: [lodashAdvisory, { id: 'MAL-1', ecosystem: 'npm', package: 'other', malicious: true, affected: [{ type: 'SEMVER', events: [{ introduced: '0' }] }] }] });
  const r = matchPackages(pkgs, b);
  const lod = r.matches.filter((m) => m.pkg.name === 'lodash');
  assert.equal(lod.length, 1);
  assert.equal(lod[0].fixed, '4.17.21');
  assert.equal(lod[0].kev, true);
  assert.equal(lod[0].epss, 0.4);
  assert.deepEqual(lod[0].cves, ['CVE-2021-23337']);
  assert.equal(r.matches.some((m) => m.advisory.malicious), true, 'malicious matches every version');
  const listed = matchPackages([{ ecosystem: 'npm', name: 'lodash', version: '4.17.15', purl: 'x', file: 'f' }], bundleWith({ advisories: [{ ...lodashAdvisory, affected: [], versions: ['4.17.15'] }] }));
  assert.equal(listed.matches.length, 1, 'explicit version list');
  const py = matchPackages([{ ecosystem: 'PyPI', name: 'Foo_Bar', version: '1.0', purl: 'x', file: 'f' }], bundleWith({ advisories: [{ id: 'PYSEC-1', ecosystem: 'PyPI', package: 'foo-bar', affected: [{ type: 'ECOSYSTEM', events: [{ introduced: '0' }, { fixed: '2.0' }] }] }] }));
  assert.equal(py.matches.length, 1, 'PyPI names normalise');
  assert.equal(matchPackages(pkgs, emptyBundle(NOW)).matches.length, 0);
  assert.deepEqual(r.unknown.map((p) => p.name), ['third'], 'an unparsable version is unknown, never clean');
  assert.deepEqual(r.unknown.map((p) => p.name), ['third'], 'an unparsable version is unknown, never clean');
});

test('audit --intel adds findings and says so when the bundle is unusable', async () => {
  const dir = await project({
    'package.json': '{"name":"probe","version":"1.0.0"}\n',
    'package-lock.json': lockText({ lodash: '4.17.15', clean: '1.0.0' }),
    'README.md': '# probe\n',
  });
  const bundle = path.join(dir, 'bundle.json');
  await writeFile(bundle, JSON.stringify(bundleWith()));
  const hit = run(['audit', dir, '--intel', bundle, '--json']);
  const rules = JSON.parse(hit.stdout).findings.map((f) => f.rule);
  assert.equal(rules.includes('AS-INT-001'), true, hit.stderr);
  const none = JSON.parse(run(['audit', dir, '--json']).stdout).findings.map((f) => f.rule);
  assert.equal(none.includes('AS-INT-001'), false, 'no bundle, no vulnerability finding');
  const missing = JSON.parse(run(['audit', dir, '--intel', path.join(dir, 'nope.json'), '--json']).stdout).findings.map((f) => f.rule);
  assert.equal(missing.includes('AS-INT-003'), true, 'unusable bundle is reported, not hidden');
  assert.equal(missing.includes('AS-INT-001'), false);
  const clean = await project({ 'package-lock.json': lockText({ lodash: '4.17.21' }), 'README.md': '# x\n' });
  assert.equal(JSON.parse(run(['audit', clean, '--intel', bundle, '--json']).stdout).findings.some((f) => f.rule === 'AS-INT-001'), false, 'fixed version stays clean');
  const mal = path.join(dir, 'mal.json');
  await writeFile(mal, JSON.stringify(bundleWith({ advisories: [{ id: 'MAL-2026-1', ecosystem: 'npm', package: 'clean', malicious: true, affected: [{ type: 'SEMVER', events: [{ introduced: '0' }] }] }] })));
  const m = JSON.parse(run(['audit', dir, '--intel', mal, '--json']).stdout).findings.find((f) => f.rule === 'AS-INT-002');
  assert.equal(m.severity, 'critical');
});

test('intel-verify and intel-status report trust, replay and expiry with the right exit code', async () => {
  const dir = await tmp();
  const { pub, priv } = keys();
  const file = path.join(dir, 'b.json');
  await writeFile(file, JSON.stringify(signBundle(bundleWith({ createdAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 864e5).toISOString() }), priv)));
  const pubFile = path.join(dir, 'pub.pem');
  await writeFile(pubFile, pub);
  const ok = run(['intel-verify', file, '--key', pubFile]);
  assert.equal(ok.status, 0, ok.stderr + ok.stdout);
  assert.match(ok.stdout, /trust: verified/);
  assert.equal(JSON.parse(run(['intel-verify', file, '--key', pubFile, '--json']).stdout).ok, true);
  assert.equal(run(['intel-verify', file]).status, 4, 'signed bundle without a key fails');
  assert.equal(run(['intel-verify', file, '--key', pubFile, '--min-sequence', '99']).status, 4, 'downgrade');
  assert.equal(run(['intel-status', file, '--key', pubFile, '--min-sequence', '99']).status, 0, 'status never fails on trust');
  assert.equal(run(['intel-verify']).status, 2);
  assert.equal(run(['intel-verify', file, '--key', path.join(dir, 'nokey.pem')]).status, 2);
  assert.equal(run(['intel-verify', file, '--key', pubFile, '--max-age', 'x']).status, 2);
  const old = path.join(dir, 'old.json');
  await writeFile(old, JSON.stringify(bundleWith({ createdAt: '2026-01-01T00:00:00Z', expiresAt: '2026-02-01T00:00:00Z' })));
  assert.equal(run(['intel-verify', old]).status, 4, 'expired bundle fails');
});

test('sbom writes CycloneDX 1.6 and SPDX 2.3 with purls', async () => {
  const pkgs = lock.parsePackageLock(lockText({ lodash: '4.17.15' }), 'package-lock.json').pkgs;
  const cdx = cycloneDx({ name: 'probe', toolVersion: '0.4.0', pkgs, now: NOW });
  assert.equal(cdx.bomFormat, 'CycloneDX');
  assert.equal(cdx.specVersion, '1.6');
  assert.equal(cdx.components[0].purl, 'pkg:npm/lodash@4.17.15');
  const sp = spdx({ name: 'probe', toolVersion: '0.4.0', pkgs, now: NOW });
  assert.equal(sp.spdxVersion, 'SPDX-2.3');
  assert.ok(JSON.stringify(sp).includes('pkg:npm/lodash@4.17.15'));
  const dir = await project({ 'package-lock.json': lockText({ lodash: '4.17.15' }) });
  const out = run(['sbom', dir]);
  assert.equal(out.status, 0, out.stderr);
  assert.equal(JSON.parse(out.stdout).specVersion, '1.6');
  assert.equal(run(['sbom', dir, '--sbom-format', 'spdx']).status, 0);
  assert.equal(run(['sbom', dir, '--sbom-format', 'xml']).status, 2);
  const w = run(['sbom', dir, '--output', 'out', '--json']);
  assert.equal(w.status, 0, w.stderr);
  assert.match(await readFile(path.join(dir, 'out', 'sbom.cdx.json'), 'utf8'), /CycloneDX/);
  assert.equal(run(['sbom', dir, '--output', 'out2', '--sbom-format', 'spdx']).status, 0);
});

test('licences are classified, policy is applied and notices list every package', async () => {
  assert.equal(classifyId('MIT'), 'permissive');
  assert.equal(classifyId('GPL-3.0-only'), 'strong-copyleft');
  assert.equal(classifyId('AGPL-3.0-or-later'), 'network-copyleft');
  assert.equal(classifyId('MPL-2.0'), 'weak-copyleft');
  assert.equal(classifyId('Nonsense-1'), 'unknown');
  assert.equal(classifyExpression('MIT OR GPL-3.0-only'), 'permissive');
  assert.equal(classifyExpression('MIT AND GPL-3.0-only'), 'strong-copyleft');
  assert.equal(classifyExpression(undefined), 'unknown');
  assert.equal(parsePolicy('{bad').errors.length > 0, true);
  const pol = parsePolicy(JSON.stringify({ deny: ['strong-copyleft'], exceptions: [{ name: 'g', reason: 'approved' }] }));
  assert.deepEqual(pol.errors, []);
  const pkgs = [
    { ecosystem: 'npm', name: 'a', version: '1', purl: 'pkg:npm/a@1', file: 'f', licence: 'MIT' },
    { ecosystem: 'npm', name: 'b', version: '1', purl: 'pkg:npm/b@1', file: 'f', licence: 'GPL-3.0-only' },
    { ecosystem: 'npm', name: 'g', version: '1', purl: 'pkg:npm/g@1', file: 'f', licence: 'GPL-3.0-only' },
    { ecosystem: 'npm', name: 'u', version: '1', purl: 'pkg:npm/u@1', file: 'f' },
  ];
  const rows = evaluateLicences(pkgs, pol.policy);
  assert.equal(rows.find((r) => r.pkg.name === 'b').verdict, 'deny');
  assert.equal(rows.find((r) => r.pkg.name === 'g').verdict, 'excepted');
  assert.equal(rows.find((r) => r.pkg.name === 'u').verdict, 'warn', 'unknown licence is a warning, not a pass');
  assert.equal(rows.find((r) => r.pkg.name === 'a').verdict !== 'deny', true);
  assert.match(renderNotice('probe', rows), /probe/);
  const dir = await project({ 'package-lock.json': JSON.stringify({ lockfileVersion: 3, packages: { 'node_modules/evil': { version: '1.0.0', license: 'GPL-3.0-only' } } }), '.archsutra/licences.json': '{"deny":["strong-copyleft"]}' });
  const res = run(['licenses', dir]);
  assert.equal(res.status, 1, res.stdout);
  assert.match(res.stdout, /deny/);
  assert.equal(run(['licenses', dir, '--policy', path.join(dir, 'none.json')]).status, 2);
  const open = await project({ 'package-lock.json': lockText({ a: '1.0.0' }) });
  assert.equal(run(['licenses', open]).status, 0);
  assert.equal(run(['licenses', open, '--json']).status, 0);
  const n = run(['notice', open, '--output', 'n']);
  assert.equal(n.status, 0, n.stderr);
  assert.match(await readFile(path.join(open, 'n', 'NOTICE'), 'utf8'), /a/);
  assert.equal(run(['notice', open]).status, 0);
  const empty = await project({ 'README.md': 'x' });
  assert.equal(run(['licenses', empty]).status, 0);
});

test('inventory reads stack versions and reports end-of-life only from a bundle', async () => {
  const dir = await project({
    Dockerfile: 'FROM node:16.20-alpine\nCMD ["node","x.js"]\n',
    'package.json': '{"name":"p","engines":{"node":">=18"}}\n',
    'README.md': '# p\n',
  });
  const none = run(['inventory', dir, '--json']);
  const rows = JSON.parse(none.stdout).inventory;
  assert.equal(rows.some((r) => r.product === 'nodejs' && r.status === 'unknown'), true, none.stderr);
  const bundle = path.join(dir, 'b.json');
  await writeFile(bundle, JSON.stringify(bundleWith({ createdAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 864e5).toISOString() })));
  const withIntel = JSON.parse(run(['inventory', dir, '--intel', bundle, '--json']).stdout).inventory;
  assert.equal(withIntel.find((r) => r.version.startsWith('16')).status, 'eol');
  assert.equal(withIntel.find((r) => !r.exact && r.version.includes('18'))?.status ?? 'unknown', 'unknown', 'a range never claims end-of-life');
  const text = run(['inventory', dir, '--intel', bundle]);
  assert.match(text.stdout, /nodejs/);
  const ics = run(['inventory', dir, '--intel', bundle, '--ics']);
  assert.match(ics.stdout, /BEGIN:VCALENDAR/);
  assert.equal(run(['inventory', dir, '--intel', bundle, '--ics', '--output', 'cal']).status, 0);
  assert.match(await readFile(path.join(dir, 'cal', 'eol-calendar.ics'), 'utf8'), /END:VCALENDAR/);
  const audit = JSON.parse(run(['audit', dir, '--intel', bundle, '--json']).stdout).findings.map((f) => f.rule);
  assert.equal(audit.includes('AS-EOL-001'), true);
  const emptyDir = await project({ 'README.md': 'x' });
  assert.match(run(['inventory', emptyDir]).stdout, /No runtime/);
  const items = [{ product: 'nodejs', version: '22.1', kind: 'runtime', path: 'Dockerfile', line: 1, exact: true, purl: 'p' }];
  const soon = evaluateEol(items, bundleWith(), new Date('2026-12-10T00:00:00Z'));
  assert.equal(soon[0].status, 'eol-soon');
  assert.equal(evaluateEol(items, bundleWith(), new Date('2024-01-01T00:00:00Z'))[0].status, 'supported');
  assert.match(renderIcs(soon, NOW), /VEVENT/);
});

test('intel-sync builds a bundle from the sources and prints every URL', async () => {
  const requests = [];
  const server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      requests.push(`${req.method} ${req.url}`);
      const send = (o) => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(o)); };
      if (req.url === '/osv/v1/querybatch') return send({ results: [{ vulns: [{ id: 'GHSA-1' }] }, {}] });
      if (req.url === '/osv/v1/vulns/GHSA-1') return send({ id: 'GHSA-1', aliases: ['CVE-2021-23337'], summary: 'bad', database_specific: { severity: 'HIGH' }, affected: [{ package: { ecosystem: 'npm', name: 'lodash' }, ranges: [{ type: 'SEMVER', events: [{ introduced: '0' }, { fixed: '4.17.21' }] }] }, { package: { ecosystem: 'npm', name: 'unrelated' }, ranges: [] }] });
      if (req.url === '/kev') return send({ vulnerabilities: [{ cveID: 'CVE-2021-23337' }, { cveID: 'CVE-1-1' }] });
      if (req.url.startsWith('/epss?cve=')) return send({ data: [{ cve: 'CVE-2021-23337', epss: '0.5' }, { cve: 'CVE-X', epss: '9' }] });
      if (req.url === '/eol/nodejs.json') return send([{ cycle: '16', eol: '2023-09-11' }, { cycle: '24', eol: false, lts: true }, { eol: 'x' }]);
      if (req.url === '/fail') { res.statusCode = 500; return res.end('no'); }
      if (req.url === '/notjson') return res.end('<html>');
      res.statusCode = 404;
      return res.end('{}');
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const endpoints = { osv: `${base}/osv`, kev: `${base}/kev`, epss: `${base}/epss`, eol: `${base}/eol` };
  try {
    const urls = [];
    const pkgs = lock.parsePackageLock(lockText({ lodash: '4.17.15', clean: '1.0.0' }), 'package-lock.json').pkgs;
    const bundle = await buildBundle(pkgs, { now: NOW, sequence: 7, endpoints, products: ['nodejs', 'Bad Name!'], onUrl: (u) => urls.push(u) });
    assert.equal(validateBundle(bundle).ok, true);
    assert.equal(bundle.advisories.length, 1);
    assert.equal(bundle.advisories[0].severity, 'high');
    assert.deepEqual(bundle.kev, ['CVE-2021-23337']);
    assert.deepEqual(bundle.epss, { 'CVE-2021-23337': 0.5 });
    assert.equal(bundle.eol.length, 2);
    assert.equal(urls.length >= 5, true);
    assert.equal(requests.filter((r) => r.startsWith('POST')).length, 1, 'one batch query');
    await assert.rejects(buildBundle(pkgs, { now: NOW, sequence: 1, endpoints, maxAdvisories: 0 }), /over the limit/);
    await assert.rejects(buildBundle(pkgs, { now: NOW, sequence: 1, endpoints: { ...endpoints, osv: `${base}/fail-osv` } }), /404/);
    await assert.rejects(buildBundle(pkgs, { now: NOW, sequence: 1, endpoints: { ...endpoints, osv: 'http://127.0.0.1:9' } }), /Could not reach/);
    const none = await buildBundle([], { now: NOW, sequence: 1, endpoints });
    assert.equal(none.advisories.length, 0, 'no packages, no advisories, no KEV fetch needed');
    await assert.rejects(buildBundle(pkgs, { now: NOW, sequence: 1, endpoints: { ...endpoints, kev: `${base}/notjson` } }), /did not return JSON/);
    await assert.rejects(buildBundle(pkgs, { now: NOW, sequence: 1, endpoints: { ...endpoints, kev: `${base}/fail` } }), /500/);
  } finally {
    server.close();
  }
  assert.deepEqual(osvToAdvisories({ nothing: true }, new Set()), []);
  assert.equal(osvToAdvisories({ id: 'MAL-1', affected: [{ package: { ecosystem: 'npm', name: 'x' }, versions: ['1.0.0'] }] }, new Set(['npm\u0000x']))[0].malicious, true);
});

test('intel-sync refuses --offline and offline audit never opens a socket', async () => {
  const dir = await project({ 'package-lock.json': lockText({ a: '1.0.0' }), 'README.md': 'x' });
  const res = run(['intel-sync', dir, '--offline']);
  assert.notEqual(res.status, 0);
  assert.match(res.stderr, /refused a network call/);
  const bundle = path.join(dir, 'b.json');
  await writeFile(bundle, JSON.stringify(bundleWith()));
  const audit = run(['audit', dir, '--intel', bundle, '--offline', '--json']);
  assert.equal(audit.status, 0, audit.stderr);
  const viaEnv = run(['audit', dir, '--json'], REPO, { ...process.env, ARCHSUTRA_INTEL: bundle });
  assert.equal(viaEnv.status, 0, viaEnv.stderr);
  assert.equal(run(['intel-sync', dir, '--output', '../escape']).status !== 0, true);
});

test('CI/CD rules fire on unsafe workflows and stay quiet on safe ones', () => {
  const rulesOf = (rel, text, ctx) => new Set(scanCicd(rel, text.split('\n'), ctx).map((h) => h.rule));
  assert.ok(CICD_RULE_IDS.length >= 20);
  const bad = [
    'on: pull_request_target',
    'jobs:',
    '  a:',
    '    steps:',
    '      - uses: actions/checkout@v4',
    '        with:',
    '          ref: ${{ github.event.pull_request.head.sha }}',
    '      - run: echo "${{ github.event.pull_request.title }}"',
    'permissions: write-all',
  ].join('\n');
  const found = rulesOf('.github/workflows/ci.yml', bad);
  assert.equal(found.has('AS-CI-001'), true);
  assert.equal(found.has('AS-CI-002'), true);
  const good = [
    'on: pull_request',
    'permissions:',
    '  contents: read',
    'jobs:',
    '  a:',
    '    runs-on: ubuntu-latest',
    '    steps:',
    '      - uses: actions/checkout@34e114876b0b11c390a56381ad16ebd13914f8d5',
    '      - run: echo "npm publish is documented elsewhere"',
    '      - run: echo "$TITLE"',
    '        env:',
    '          TITLE: ${{ github.event.pull_request.title }}',
  ].join('\n');
  assert.deepEqual([...rulesOf('.github/workflows/ci.yml', good)].filter((r) => r !== 'AS-CI-005'), [], 'safe workflow raises nothing but at most pinning notes');
  const docker = rulesOf('Dockerfile', 'FROM node:22\nCOPY . .\nUSER node\n', { dockerignore: [] });
  assert.equal(docker.has('AS-DK-003'), true);
  assert.equal(docker.has('AS-DK-005'), true);
  const safe = rulesOf('Dockerfile', 'FROM node:22\nCOPY . .\nUSER node\nHEALTHCHECK CMD true\n', { dockerignore: ['.env', '.git'] });
  assert.equal(safe.has('AS-DK-003'), false);
  assert.equal(safe.has('AS-DK-005'), false);
});

test('new commands appear in help and reject unknown flags with a hint', () => {
  const help = run(['--help']).stdout;
  for (const c of ['intel-verify', 'intel-status', 'intel-sync', 'sbom', 'inventory', 'licenses', 'notice']) assert.match(help, new RegExp(`^  ${c}\\s`, 'm'));
  const bad = run(['sbom', '--sbom-fromat', 'spdx']);
  assert.equal(bad.status, 2);
  assert.match(bad.stderr, /sbom-format/);
});
