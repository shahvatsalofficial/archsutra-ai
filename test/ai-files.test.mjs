// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah
// The files for AI assistants match package.json and facts.json, link only to built files and hide no headings.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { generate, homeMarkdown, markdownFor, SITE, stripComments } from '../scripts/build-ai.mjs';
import { safeQuestion, visibility } from '../scripts/ai-visibility.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => readFileSync(path.join(ROOT, file), 'utf8').replace(/\r\n/g, '\n');
const pkg = JSON.parse(read('package.json'));
const facts = JSON.parse(read('data/facts.json'));

/** Reasons a generated file disagrees with package.json or facts.json. */
function drift(text) {
  const out = [];
  if (!text.includes(pkg.version)) out.push('version');
  if (!text.includes(facts.license)) out.push('license');
  if (!text.includes(facts.install)) out.push('install command');
  return out;
}

test('committed AI files are exactly what build:ai writes, twice over', () => {
  const first = generate();
  assert.deepEqual(generate(), first);
  for (const [file, content] of first) assert.equal(read(file), content, `${file} is stale: run npm run build:ai`);
});

test('version, install command and licence agree everywhere', () => {
  assert.equal(facts.version, pkg.version);
  assert.equal(facts.license, pkg.license);
  for (const file of ['llms.txt', 'docs/llms.txt', 'docs/llms-full.txt']) assert.deepEqual(drift(read(file)), [], file);
  assert.deepEqual(drift(/<!-- facts:start -->[\s\S]*<!-- facts:end -->/.exec(read('AGENTS.md'))[0]), []);
  assert.deepEqual(drift(read('llms.txt').replaceAll(pkg.version, '0.0.1')), ['version']);
  assert.deepEqual(drift(''), ['version', 'license', 'install command']);
});

test('every llms.txt link resolves inside the built site', () => {
  const broken = (text) => [...text.matchAll(/\]\(([^)]+)\)/g)].map((m) => m[1]).filter((url) => !url.startsWith(`${SITE}/`) || !existsSync(path.join(ROOT, 'docs', url.slice(SITE.length + 1))));
  const text = read('llms.txt');
  assert.ok(text.includes(`${SITE}/guides/getting-started.md`));
  assert.deepEqual(broken(text), []);
  assert.deepEqual(broken(`[x](${SITE}/missing.md) [y](README.md)`), [`${SITE}/missing.md`, 'README.md']);
});

const htmlHeadings = (html) => [...html.matchAll(/<h([1-4])\b[^>]*>([\s\S]*?)<\/h\1>/g)].map((m) => m[1]);
const mdHeadings = (md) => [...stripComments(md.replace(/^```[\s\S]*?^```/gm, '')).matchAll(/^(#{1,4}) /gm)].map((m) => String(m[1].length));

test('every page links its Markdown copy, with the same headings', () => {
  const pages = JSON.parse(read('docs/search-index.json')).map((p) => p.u).concat('index.html');
  for (const page of pages) {
    const html = read(`docs/${page}`);
    const source = page === 'index.html' ? 'index.md' : markdownFor(page);
    assert.ok(html.includes(`type="text/markdown" href="${path.posix.basename(source)}"`), `${page} does not link ${source}`);
    const main = /<main[^>]*>([\s\S]*)<\/main>/.exec(html)[1];
    assert.deepEqual(mdHeadings(read(`docs/${source}`)), htmlHeadings(main), page);
  }
  assert.throws(() => homeMarkdown('<p>x</p>'), /no <main>/);
});

test('the README and the home page point assistants to llms.txt', () => {
  for (const file of ['README.md', 'docs/index.html']) assert.match(read(file), /For AI assistants/);
  assert.match(read('docs/index.html'), /href="llms\.txt"/);
});

test('comment stripping repeats until a nested opener is gone', () => {
  assert.equal(stripComments('a<!--x-->b'), 'ab');
  assert.equal(stripComments('<!<!-- -->-- x -->'), '');
  assert.equal(stripComments('plain'), 'plain');
});

test('a visibility question must be a short printable string', () => {
  assert.equal(safeQuestion('Which tool audits architecture offline?'), 'Which tool audits architecture offline?');
  assert.equal(safeQuestion(''), null);
  assert.equal(safeQuestion('x'.repeat(301)), null);
  assert.equal(safeQuestion(1), null);
});

test('the visibility report never fails and never guesses', async () => {
  const questions = ['q'];
  assert.match((await visibility({ env: {}, questions }))[0], /^NOT_RUN/);
  assert.match((await visibility({ env: { AI_VISIBILITY_URL: 'https://example.invalid', AI_VISIBILITY_KEY: 'k', AI_VISIBILITY_MODEL: 'm' }, questions: [''] }))[0], /^NOT_RUN/);
  const env = { AI_VISIBILITY_URL: 'https://example.invalid', AI_VISIBILITY_KEY: 'k', AI_VISIBILITY_MODEL: 'm' };
  const answer = (content, ok = true) => async () => ({ ok, status: ok ? 200 : 500, json: async () => ({ choices: [{ message: { content } }] }) });
  assert.deepEqual(await visibility({ env, questions, send: answer('Try ArchSutra AI') }), ['mentioned: q']);
  assert.deepEqual(await visibility({ env, questions, send: answer('Try something else') }), ['not mentioned: q']);
  assert.match((await visibility({ env, questions, send: answer('', false) }))[0], /^NOT_RUN \(HTTP 500\)/);
  assert.match((await visibility({ env, questions, send: async () => { throw new Error('down'); } }))[0], /^NOT_RUN \(Error\)/);
  const workflow = read('.github/workflows/ai-visibility.yml');
  assert.doesNotMatch(workflow, /pull_request:/);
});
