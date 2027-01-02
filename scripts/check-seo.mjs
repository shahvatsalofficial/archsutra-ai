#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah
//
// Basic search rules for every built page. Offline. Usage: node scripts/check-seo.mjs [dir]
// Pages kept out of search on purpose are listed in <dir>/seo/noindex.json.

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { brokenLinks } from './check-links.mjs';

export const SITE = 'https://shahvatsalofficial.github.io/archsutra-ai';
export const MAX_TITLE = 60;
export const MAX_DESCRIPTION = 155;
export const MAX_BYTES = 300 * 1024;

/** The one address of a page: folder pages end in a slash. */
export const canonicalFor = (page) => `${SITE}/${page.replace(/(^|\/)index\.html$/, '$1')}`;

const htmlFiles = (dir, base = '') =>
  readdirSync(path.join(dir, base), { withFileTypes: true }).flatMap((e) => {
    const rel = base ? `${base}/${e.name}` : e.name;
    if (e.isDirectory()) return htmlFiles(dir, rel);
    return e.name.endsWith('.html') ? [rel] : [];
  });

const unescape = (s) => s.replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const meta = (html, key) => {
  const m = new RegExp(`<meta (?:name|property)="${key}" content="([^"]*)"`).exec(html);
  return m ? unescape(m[1]) : '';
};

/** HTML, styles and scripts a visitor downloads for one page. Images are not counted. */
function weight(dir, page, html) {
  const own = [...html.matchAll(/<(?:link rel="stylesheet" href|script src)="([^"]+)"/g)]
    .map((m) => m[1])
    .filter((u) => !/^(https?:)?\/\//.test(u))
    .map((u) => path.resolve(dir, path.dirname(page), u.split(/[?#]/)[0]));
  return Buffer.byteLength(html) + own.reduce((sum, f) => sum + (existsSync(f) ? statSync(f).size : 0), 0);
}

export function problems(dir) {
  const allow = new Set(JSON.parse(readFileSync(path.join(dir, 'seo', 'noindex.json'), 'utf8')));
  const sitemap = new Set([...readFileSync(path.join(dir, 'sitemap.xml'), 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]));
  const pages = htmlFiles(dir).sort();
  if (!pages.length) throw new Error('no pages found');
  const out = [];
  const titles = new Map();
  const descriptions = new Map();
  const unique = (seen, value, page, what) => {
    if (seen.has(value)) out.push(`${page}: same ${what} as ${seen.get(value)}`);
    else seen.set(value, page);
  };

  for (const page of pages) {
    const html = readFileSync(path.join(dir, page), 'utf8');
    let body = html;
    for (let prev = ''; prev !== body;) {
      prev = body;
      body = body.replace(/<script\b[\s\S]*?<\/script\b[^>]*>/gi, '');
    }
    const noindex = /\bnoindex\b/.test(meta(html, 'robots'));
    if (noindex !== allow.has(page)) out.push(`${page}: ${noindex ? 'noindex but not listed in seo/noindex.json' : 'listed in seo/noindex.json without noindex'}`);
    for (const img of body.matchAll(/<img\b[^>]*>/g)) if (!/\salt=/.test(img[0])) out.push(`${page}: image without alt`);
    if (weight(dir, page, html) > MAX_BYTES) out.push(`${page}: more than ${MAX_BYTES} bytes without images`);
    if (noindex) {
      if (sitemap.has(canonicalFor(page))) out.push(`${page}: noindex page is in sitemap.xml`);
      continue;
    }
    const title = unescape(/<title>([^<]*)<\/title>/.exec(html)?.[1] ?? '');
    const description = meta(html, 'description');
    if (!title || title.length > MAX_TITLE) out.push(`${page}: title is ${title ? `${title.length} characters` : 'missing'}`);
    else unique(titles, title, page, 'title');
    if (!description || description.length > MAX_DESCRIPTION) out.push(`${page}: description is ${description ? `${description.length} characters` : 'missing'}`);
    else unique(descriptions, description, page, 'description');
    const canonical = /<link rel="canonical" href="([^"]+)"/.exec(html)?.[1];
    if (canonical !== canonicalFor(page)) out.push(`${page}: canonical is ${canonical ?? 'missing'}`);
    const h1 = (body.match(/<h1\b/g) ?? []).length;
    if (h1 !== 1) out.push(`${page}: ${h1} h1 elements`);
    if (!/\.(png|jpe?g)$/.test(meta(html, 'og:image'))) out.push(`${page}: no PNG or JPG og:image`);
    if (!meta(html, 'twitter:card')) out.push(`${page}: no twitter:card`);
    if (!html.includes('application/ld+json')) out.push(`${page}: no JSON-LD`);
    if (!sitemap.has(canonicalFor(page))) out.push(`${page}: missing from sitemap.xml`);
  }
  if (!existsSync(path.join(dir, '404.html'))) out.push('404.html is missing');
  return [...out, ...brokenLinks(dir)];
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let found;
  try {
    found = problems(process.argv[2] ?? 'docs');
  } catch (error) {
    console.error(`NOT_RUN: ${error.message}`);
    process.exit(1);
  }
  for (const p of found) console.error(p);
  console.log(found.length ? `check-seo: ${found.length} problem(s)` : 'check-seo: all pages pass');
  process.exit(found.length ? 1 : 0);
}
