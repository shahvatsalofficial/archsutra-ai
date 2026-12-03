// Secret-looking values are assembled at run time so this file does not trip the scanner it tests.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { runAudit } from '../dist/audit.js';
import { walk, compileGlob } from '../dist/fsutil.js';
import { buildMap } from '../dist/map.js';
import { detectSecrets, redact } from '../dist/redact.js';
import { PROVIDER_PATTERNS } from '../dist/secret-patterns.js';
import { renderSarif, findingsJson, renderAuditReport } from '../dist/report.js';
import { validateFindings } from '../dist/verify.js';
import { renderMarkdownHtml } from '../dist/html.js';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist', 'cli.js');
const cli = (args, cwd) => spawnSync(process.execPath, [CLI, ...args], { cwd, encoding: 'utf8' });

async function project(name, files = {}) {
  const root = await mkdtemp(path.join(tmpdir(), `as0-${name}-`));
  for (const [rel, content] of Object.entries(files)) await put(root, rel, content);
  return root;
}
async function put(root, rel, content) {
  await mkdir(path.dirname(path.join(root, rel)), { recursive: true });
  await writeFile(path.join(root, rel), content);
}
const done = (root) => rm(root, { recursive: true, force: true, maxRetries: 5 });
const rules = (res) => Object.fromEntries(res.findings.map((f) => [f.rule, f.evidence.length]));

const MIXED = 'aB3dE5fG7hI9jK1lM3nO5pQ7rS9tU1vW'.repeat(4);
const HEX = '0123456789abcdef'.repeat(8);
const body = (n, alphabet = MIXED) => alphabet.slice(0, n);

test('every provider pattern matches a well-formed value, redacts it, and ignores a bare prefix', () => {
  const j = (...p) => p.join('');
  const upper = body(80).toUpperCase();
  const samples = {
    'aws-access-key': j('AKIA', upper.slice(0, 16)), 'github-token': j('gh', 'p_', body(36)), 'github-pat': j('github_', 'pat_', body(40)),
    'gitlab-token': j('gl', 'pat-', body(24)), 'anthropic-key': j('sk-', 'ant-', body(40)), 'openai-style-key': j('sk', '-', body(40)),
    'groq-key': j('gsk', '_', body(48)), 'replicate-token': j('r8', '_', body(38)), 'perplexity-key': j('pplx', '-', body(48)),
    'huggingface-token': j('hf', '_', body(34)), 'databricks-token': j('da', 'pi', body(32, HEX)), 'slack-token': j('xo', 'xb-', body(24)),
    'slack-webhook': j('https://hooks.slack.com/', 'services/T', upper.slice(0, 8), '/B', upper.slice(0, 8), '/', body(24)),
    'discord-webhook': j('https://discord.com/', 'api/webhooks/123456789012345678/', body(60)),
    'teams-webhook': j('https://acme.webhook.', 'office.com/webhookb2/', body(60)), 'telegram-bot-token': j('123456789:', 'AA', body(33)),
    'google-api-key': j('AI', 'za', body(35)), 'google-oauth-secret': j('GOC', 'SPX-', body(28)), 'azure-storage-key': j('Account', 'Key=', body(64), '=='),
    'digitalocean-token': j('dop', '_v1_', body(64, HEX)), 'stripe-secret-key': j('sk_', 'live_', body(24)), 'stripe-webhook-secret': j('wh', 'sec_', body(32)),
    'square-token': j('sq0', 'atp-', body(22)), 'shopify-token': j('shp', 'at_', body(32, HEX)), 'razorpay-live-key': j('rzp_', 'live_', body(14)),
    'flutterwave-key': j('FLW', 'SECK-', body(32, HEX), '-X'), 'sendgrid-key': j('SG', '.', body(22), '.', body(43)),
    'brevo-key': j('xkey', 'sib-', body(64, HEX), '-', body(16)), 'mailgun-key': j('ke', 'y-', body(32, HEX)), 'mailchimp-key': j(body(32, HEX), '-us', '12'),
    'twilio-key': j('S', 'K', body(32, HEX)), 'npm-token': j('np', 'm_', body(36)), 'pypi-token': j('pypi-', 'AgEIcHlwaS5vcmc', body(60)),
    'rubygems-key': j('ruby', 'gems_', body(48, HEX)), 'dockerhub-token': j('dckr', '_pat_', body(27)), 'clojars-token': j('CLOJ', 'ARS_', body(60).toLowerCase()),
    'atlassian-token': j('ATA', 'TT3', body(70)), 'linear-key': j('lin_', 'api_', body(40)), 'notion-token': j('nt', 'n_', body(44)),
    'figma-token': j('fig', 'd_', body(44)), 'airtable-token': j('pa', 't', body(14), '.', body(64, HEX)), 'postman-key': j('PM', 'AK-', body(24, HEX), '-', body(34, HEX)),
    'contentful-token': j('CF', 'PAT-', body(43)), 'newrelic-key': j('NR', 'AK-', upper.slice(0, 27)), 'grafana-token': j('gl', 'sa_', body(32), '_', body(8, HEX)),
    'sentry-token': j('sntry', 's_', body(48)), 'dynatrace-token': j('dt0', 'c01.', upper.slice(0, 24), '.', upper.slice(0, 64)),
    'doppler-token': j('dp.', 'pt.', body(44)), 'vault-token': j('hv', 's.', body(95)), 'terraform-cloud-token': j(body(14), '.atlas', 'v1.', body(64)),
    'pulumi-token': j('pu', 'l-', body(40, HEX)), 'planetscale-token': j('pscale', '_tkn_', body(40)), 'supabase-token': j('sb', 'p_', body(40, HEX)),
    'netlify-token': j('nf', 'p_', body(40)), 'fly-token': j('fm', '2_', body(64)), 'render-key': j('rn', 'd_', body(30)),
    'sonar-token': j('sq', 'p_', body(40, HEX)), 'prefect-key': j('pn', 'u_', body(36)), 'easypost-key': j('EZ', 'AK', body(54, HEX)),
    'mapbox-secret': j('sk.', 'eyJ', body(70)), 'age-secret-key': j('AGE-SECRET', '-KEY-1', upper.slice(0, 58)),
    jwt: j('ey', 'J', body(20), '.ey', 'J', body(20), '.', body(24)),
  };
  assert.deepEqual(PROVIDER_PATTERNS.map((p) => p.name).filter((n) => !(n in samples)), [], 'pattern without a sample');
  assert.ok(PROVIDER_PATTERNS.length >= 60);
  for (const { name } of PROVIDER_PATTERNS) {
    const line = `value = ${samples[name]} end`;
    assert.equal(detectSecrets(line)[0]?.kind, name, name);
    assert.ok(!redact(line).includes(samples[name]), `${name} not redacted`);
    assert.deepEqual(detectSecrets(`value = ${samples[name].slice(0, 6)} end`), [], `${name} matched a stub`);
  }
});

test('credential files are reported without echoing their value', async () => {
  const value = ['hunter', '2hunter2'].join('');
  const root = await project('files', {
    '.npmrc': `//registry.example.org/:_authToken=${value}\n`,
    '.netrc': `machine h login me password ${value}\n`,
    '.pypirc': `[pypi]\npassword = ${value}\n`,
    '.git-credentials': `https://me:${value}@git.internal\n`,
    'sub/.npmrc': '//r/:_authToken=${NPM_TOKEN}\n',
  });
  const res = await runAudit(root);
  assert.equal(rules(res)['AS-SEC-001'], 4);
  assert.ok(!JSON.stringify(res).includes(value));
  await done(root);
});

test('--history finds a key that was committed and then removed', async () => {
  const root = await project('hist');
  const git = (...a) => assert.equal(spawnSync('git', ['-C', root, '-c', 'user.email=t@t.test', '-c', 'user.name=t', '-c', 'commit.gpgsign=false', ...a]).status, 0, a.join(' '));
  const key = ['AKIA', 'ABCDEFGHIJKLMNOP'].join('');
  git('init', '-q');
  await put(root, 'a.js', `const k = "${key}";\n`);
  git('add', '-A');
  git('commit', '-qm', 'one');
  const begin = ['-----BEGIN ', 'PRIVATE KEY-----'].join('');
  await put(root, 'doc.js', `const mention = "${begin}";\n`);
  await put(root, 'id.pem', `${begin}\n${'QUJDREVG'.repeat(8)}\n`);
  git('add', '-A');
  git('commit', '-qm', 'headers');
  git('rm', '-q', 'doc.js', 'id.pem');
  git('commit', '-qm', 'gone');
  await put(root, 'a.js', 'const k = process.env.K;\n');
  git('commit', '-qam', 'two');
  assert.equal(rules(await runAudit(root))['AS-SEC-001'], undefined);
  const res = await runAudit(root, undefined, { history: true });
  const hit = res.findings.find((f) => f.rule === 'AS-SEC-001').evidence;
  assert.deepEqual(hit.map((e) => e.path).sort(), ['a.js', 'id.pem'], 'the bare header in doc.js is not a key');
  assert.match(hit[0].excerpt, /git history [0-9a-f]+/);
  assert.ok(!JSON.stringify(res).includes(key));
  assert.equal(cli(['audit', await project('nogit'), '--history']).status, 5);
  await done(root);
});

test('extra rules fire on bad code and stay quiet on the safe form', async () => {
  const bad = {
    'a.js': [
      'const sessionToken = Math.random().toString(36);',
      'el.innerHTML = userBio;',
      'app.use(cors({ origin: true,\n  credentials: true }));',
      "jwt.verify(t, k, { algorithms: ['none'] });",
      'fs.readFile(req.query.file, cb);',
      'fetch(req.query.url);',
      "const c = crypto.createCipheriv('aes-128-ecb', k, null);",
      'const rows = db.query(`\n  SELECT * FROM users\n  WHERE id = ${id}\n`);',
    ].join('\n'),
    'b.py': 'p = etree.XMLParser(resolve_entities=True)\ncur.execute(f"""\n  SELECT * FROM t\n  WHERE a = {a}\n""")\n',
    'c.php': "<?php system($_GET['c']);\n",
  };
  const root = await project('bad', bad);
  const got = rules(await runAudit(root));
  for (const id of ['009', '010', '011', '012', '013', '014', '015', '016', '017']) assert.ok(got[`AS-SEC-${id}`], `AS-SEC-${id}`);
  assert.equal(got['AS-SEC-005'], 2, 'multi-line SQL');
  await done(root);
  const safe = await project('safe', {
    'a.js': [
      'const delay = Math.random() * 100;',
      "el.innerHTML = '';",
      "box.hidden = true; box.innerHTML = ''; return;",
      'el.innerHTML = DOMPurify.sanitize(userBio);',
      'app.use(cors({ origin: true }));',
      "fs.readFile(path.join(root, 'x'), cb);",
      'const rows = db.query(`\n  SELECT * FROM users\n  WHERE id = $1\n`, [id]);',
    ].join('\n'),
  });
  assert.deepEqual(Object.keys(rules(await runAudit(safe))).filter((r) => r.startsWith('AS-SEC')), []);
  await done(safe);
});

test('baseline, --fail-on-new, exit reason and suppressions', async () => {
  const root = await project('base', { 'src/a.js': 'eval(x);\n' });
  assert.equal(cli(['audit', root, '--fail-on-new']).status, 2, 'no baseline yet');
  assert.equal(cli(['baseline', 'create', root]).status, 0);
  assert.equal(cli(['baseline', 'create', root]).status, 2, 'create does not overwrite');
  const same = cli(['audit', root, '--fail-on-new', '--json']);
  assert.equal(same.status, 0, same.stderr);
  assert.equal(JSON.parse(same.stdout).exitReason, 'ok');
  await put(root, 'src/b.js', 'eval(y);\n');
  const worse = cli(['audit', root, '--fail-on-new', '--fail-on', 'high', '--json']);
  assert.equal(worse.status, 1);
  const parsed = JSON.parse(worse.stdout);
  assert.equal(parsed.exitReason, 'new-findings');
  assert.equal(parsed.newLocations, 1);
  assert.equal(cli(['audit', root, '--fail-on-new', '--fail-on', 'critical']).status, 0);
  assert.equal(cli(['baseline', 'update', root]).status, 0);
  assert.equal(cli(['audit', root, '--fail-on-new']).status, 0);

  const print = (await runAudit(root)).findings.find((f) => f.rule === 'AS-SEC-004').evidence.find((e) => e.path === 'src/b.js').fingerprint;
  await put(root, '.archsutra/suppress.json', JSON.stringify([
    { fingerprint: print, reason: 'accepted', owner: 'sam' },
    { rule: 'AS-SEC-004', path: 'src/**/a.js', reason: 'old', expires: '2000-01-01' },
  ]));
  const res = await runAudit(root);
  assert.deepEqual(res.findings.find((f) => f.rule === 'AS-SEC-004').evidence.map((e) => e.path), ['src/a.js']);
  assert.equal(res.suppressed[0].reason, 'accepted');
  assert.ok(renderSarif(res).runs[0].results.some((r) => r.suppressions?.[0].justification === 'accepted'));
  const listed = cli(['suppressions', root]).stdout;
  assert.match(listed, /EXPIRED AS-SEC-004/);
  assert.match(listed, /active .*owner=sam/);
  await put(root, '.archsutra/suppress.json', JSON.stringify([{ rule: 'AS-SEC-004', path: 'src/*.js', reason: 'glob' }]));
  assert.equal(rules(await runAudit(root))['AS-SEC-004'], undefined);
  await done(root);
});

test('scorecard states rules and confidence and can be turned off; output validates', async () => {
  const root = await project('score', { 'a.js': 'x\n' });
  const res = await runAudit(root);
  const security = res.scorecard.find((s) => s.category === 'Security');
  assert.equal(security.rating, 'no findings');
  assert.equal(security.confidence, 'low');
  assert.ok(security.rules > 0);
  assert.deepEqual(validateFindings(findingsJson(res)), []);
  const off = await runAudit(root, undefined, { noScore: true });
  assert.deepEqual(off.scorecard, []);
  assert.ok(!renderAuditReport(off).includes('## Scorecard'));
  const sarif = renderSarif(await runAudit(await project('cwe', { 'a.js': 'eval(x);\n' }))).runs[0];
  assert.equal(sarif.taxonomies[0].taxa[0].id, '95');
  assert.equal(sarif.results[0].locations[0].physicalLocation.artifactLocation.uriBaseId, '%SRCROOT%');
  await done(root);
});

test('report links are not unescaped twice', () => {
  const html = renderMarkdownHtml('[x](https://e.test/?a=&lt;b&c=1)', 't');
  assert.match(html, /href="https:\/\/e\.test\/\?a=&amp;lt;b&amp;c=1"/);
});

test('globs', () => {
  assert.ok(compileGlob('*.log').test('a/b/x.log'));
  assert.ok(compileGlob('src/**/*.ts').test('src/a.ts'));
  assert.ok(compileGlob('src/**/*.ts').test('src/a/b/c.ts'));
  assert.ok(!compileGlob('src/*.ts').test('src/a/b.ts'));
  assert.ok(compileGlob('gen/').test('gen/x.js'));
  assert.ok(!compileGlob('gen').test('regen/x.js'));
});

test('limits sample every folder; skipped paths are listed; excludes work', async () => {
  const files = { '.archsutraignore': '# generated\nsecretgen/\n', 'secretgen/x.js': 'x', 'bin/run.sh': 'x', 'build/tool.js': 'x', 'big.js': 'x'.repeat(600 * 1024) };
  for (const dir of ['apps/a', 'libs/m', 'services/z', 'web']) for (let i = 0; i < 20; i++) files[`${dir}/f${i}.js`] = 'x';
  const root = await project('fair', files);
  const c = await walk(root, { maxFiles: 12 });
  assert.equal(c.truncated, true);
  for (const f of c.folders) assert.ok(f.scanned >= 1, `${f.name} never sampled`);
  const reasons = Object.fromEntries(c.skippedPaths.map((p) => [p.path, p.reason]));
  assert.equal(reasons.secretgen, 'excluded');
  const all = (await walk(root)).files.map((f) => f.rel);
  assert.ok(all.includes('bin/run.sh') && all.includes('build/tool.js'), 'bin and build are source unless proven output');
  assert.ok(!all.includes('big.js'));
  assert.deepEqual((await walk(root, { include: ['web/**'], exclude: ['web/f1*.js'] })).files.every((f) => f.rel.startsWith('web/') && !f.rel.startsWith('web/f1')), true);
  await done(root);
  const rust = await project('rust', { 'Cargo.toml': '[package]\n', 'target/x.rs': 'x', 'src/lib.rs': 'x' });
  assert.ok(!(await walk(rust)).files.some((f) => f.rel.startsWith('target/')));
  assert.equal(cli(['audit', rust, '--respect-gitignore']).status, 5);
  await done(rust);
});

test('declared workspaces define module boundaries', async () => {
  const root = await project('ws', {
    'package.json': '{"name":"r","workspaces":["tools/*"]}',
    'tools/one/package.json': '{"name":"one"}', 'tools/one/src/i.js': "import x from '../../two/src/i.js';\n",
    'tools/two/package.json': '{"name":"two"}', 'tools/two/src/i.js': 'export default 1;\n',
  });
  const map = await buildMap(root);
  assert.deepEqual(map.modules.map((m) => m.name).sort(), ['tools/one', 'tools/two']);
  assert.equal(map.edges[0].to, 'tools/two');
  await done(root);
});

test('docs-lint catches a stale pin, an unknown command or option and a missing rule', async () => {
  const { lint } = await import('../scripts/docs-lint.mjs');
  const help = '  audit [path]   x\n  --strict  y\n';
  const bad = ['npx --yes archsutra-ai@0.0.1 audit .', 'archsutra frobnicate .', 'archsutra audit . --nope', 'we run 19 rules'].join('\n');
  const found = lint([['README.md', bad]], help, ['AS-SEC-001']);
  for (const want of [/pins archsutra-ai@0\.0\.1/, /unknown command "frobnicate"/, /unknown option --nope/, /lacks AS-SEC-001/, /says 19 rules/]) assert.ok(found.some((p) => want.test(p)), String(want));
  assert.deepEqual(lint([['README.md', 'archsutra audit . --strict']], help, []), []);
});

test('a hostile glob cannot stall the scan', () => {
  const start = Date.now();
  for (const g of [`${'*'.repeat(200)}x`, `${'*a'.repeat(60)}b`, `${'**/'.repeat(60)}z`]) assert.equal(compileGlob(g).test(`${'a/'.repeat(40)}${'a'.repeat(400)}`), false);
  assert.ok(Date.now() - start < 2000);
  assert.ok(compileGlob('**/*.ts').test('a.ts'));
  assert.ok(compileGlob('a/**').test('a/b/c'));
  assert.ok(!compileGlob('a/?').test('a//'));
  assert.ok(compileGlob('\u{1F600}?.js').test('\u{1F600}\u{1F600}.js'));
});
