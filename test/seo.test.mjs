// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah
// Search rules on the built site, one planted break each, and JSON-LD that matches the visible text.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { canonicalFor, problems } from '../scripts/check-seo.mjs';
import { seoLive } from '../scripts/seo-live.mjs';

const DOCS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'docs');

const page = (name, { title = `T ${name}`, description = `D ${name}`, canonical = canonicalFor(name), body = '<h1>x</h1>', head = '' } = {}) =>
  `<!doctype html><head>${head}<title>${title}</title><meta name="description" content="${description}"><link rel="canonical" href="${canonical}"><meta property="og:image" content="x.png"><meta name="twitter:card" content="summary"><script type="application/ld+json">{}</script></head><body>${body}</body>`;

function site(t, pages, { listed = Object.keys(pages), noindex = [] } = {}) {
  const dir = mkdtempSync(path.join(tmpdir(), 'archsutra-seo-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(path.join(dir, 'seo'));
  writeFileSync(path.join(dir, 'seo', 'noindex.json'), JSON.stringify(['404.html', ...noindex]));
  writeFileSync(path.join(dir, 'sitemap.xml'), listed.map((n) => `<loc>${canonicalFor(n)}</loc>`).join(''));
  writeFileSync(path.join(dir, '404.html'), '<meta name="robots" content="noindex">');
  for (const [name, html] of Object.entries(pages)) writeFileSync(path.join(dir, name), html);
  return dir;
}

test('the built site passes', () => assert.deepEqual(problems(DOCS), []));

test('each planted break is reported', (t) => {
  const two = (other, options) => problems(site(t, { 'a.html': page('a.html'), 'b.html': other }, options)).join('\n');
  assert.equal(two(page('b.html')), '');
  const cases = [
    [page('b.html', { title: 'x'.repeat(61) }), /61 characters/],
    [page('b.html', { title: 'T a.html' }), /same title/],
    [page('b.html', { title: '' }), /title is missing/],
    [page('b.html', { description: 'x'.repeat(156) }), /156 characters/],
    [page('b.html', { description: 'D a.html' }), /same description/],
    [page('b.html', { canonical: 'https://example.com/' }), /canonical/],
    [page('b.html', { body: '' }), /0 h1/],
    [page('b.html', { body: '<h1>x</h1><h1>y</h1>' }), /2 h1/],
    [page('b.html', { body: '<h1>x</h1><img src="a.html">' }), /without alt/],
    [page('b.html', { body: '<h1>x</h1><a href="gone.html">g</a>' }), /missing gone\.html/],
    [page('b.html', { head: '<meta name="robots" content="noindex">' }), /not listed/],
    [page('b.html', { body: `<h1>x</h1>${'y'.repeat(300 * 1024)}` }), /bytes/],
  ];
  for (const [html, pattern] of cases) assert.match(two(html), pattern);
  assert.match(two(page('b.html'), { listed: ['a.html'] }), /missing from sitemap/);
});

test('JSON-LD questions and breadcrumbs are visible on the page', () => {
  const text = (html) => {
    let out = html.replace(/<a class="anchor"[^>]*>#<\/a>/g, '');
    for (let prev = ''; prev !== out;) {
      prev = out;
      out = out.replace(/<[^>]+>/g, '');
    }
    return out.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  };
  let questions = 0;
  for (const file of ['index.html', 'handbook/11-glossary-and-faq.html']) {
    const html = readFileSync(path.join(DOCS, file), 'utf8');
    const shown = text(/<main[\s\S]*<\/main>/.exec(html)[0]);
    for (const [, json] of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
      for (const q of JSON.parse(json).mainEntity ?? []) {
        questions += 1;
        assert.ok(shown.includes(q.name), q.name);
        assert.ok(shown.includes(q.acceptedAnswer.text), q.name);
      }
    }
  }
  assert.ok(questions >= 8, `only ${questions} questions`);
  assert.match(readFileSync(path.join(DOCS, 'index.html'), 'utf8'), /"SoftwareApplication"/);
});

test('the live check reports and never guesses', async () => {
  const home = 'https://shahvatsalofficial.github.io/archsutra-ai/';
  const ok = await seoLive(async (url) => (String(url).includes('indexnow') ? { status: 200 } : { ok: true, json: async () => ({ lighthouseResult: { categories: { seo: { score: 0.98 } } } }) }), [home]);
  assert.deepEqual(ok, ['IndexNow: HTTP 200', `Lighthouse ${home}: seo 98`]);
  const down = await seoLive(async () => { throw new Error('down'); }, [home]);
  assert.ok(down.every((line) => line.includes('NOT_RUN')));
  const blocked = await seoLive(async () => ({ status: 200 }), ['https://evil.example/']);
  assert.ok(blocked.every((line) => line.includes('NOT_RUN')));
});