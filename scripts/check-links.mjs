// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah
//
// Internal links and anchors of the built site. External links are not fetched.
// Usage: node scripts/check-links.mjs [dir]   Exit 1 on a broken link, or when there is nothing to check.

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const pages = (dir) => readdirSync(dir, { recursive: true }).map(String).filter((f) => f.endsWith('.html')).sort();

const idsOf = (html) => new Set([...html.matchAll(/\s(?:id|name)="([^"]+)"/g)].map((m) => m[1]));

/** Drop script, style, pre and code blocks. Repeat until stable so a nested opener cannot survive one pass. */
export function withoutSamples(html) {
  const block = /<(script|style|pre|code)\b[\s\S]*?<\/\1>/gi;
  let prev;
  do {
    prev = html;
    html = html.replace(block, '');
  } while (html !== prev);
  return html;
}

export function brokenLinks(dir) {
  const list = pages(dir);
  if (!list.length) return [`NOT_RUN: no HTML pages in ${dir}`];
  const problems = [];
  for (const page of list) {
    // Code samples show markup as text; they are not links.
    const source = withoutSamples(readFileSync(path.join(dir, page), 'utf8'));
    // A page with <base> (the 404 page) resolves its links from the site root.
    const from = /<base\s/.test(source) ? '.' : path.dirname(page);
    const html = source.replace(/<base\s[^>]*>/g, '');
    for (const [, url] of html.matchAll(/\s(?:href|src)="([^"]*)"/g)) {
      if (!url || /^([a-z][a-z0-9+.-]*:|\/\/)/i.test(url)) continue;
      const [file, anchor] = url.split('#');
      let target = file ? path.resolve(dir, from, decodeURI(file.split('?')[0])) : path.resolve(dir, page);
      if (existsSync(target) && statSync(target).isDirectory()) target = path.join(target, 'index.html');
      if (!existsSync(target)) problems.push(`${page}: missing ${url}`);
      else if (anchor && target.endsWith('.html') && !idsOf(readFileSync(target, 'utf8')).has(anchor)) problems.push(`${page}: no anchor ${url}`);
    }
  }
  return problems;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const problems = brokenLinks(process.argv[2] ?? 'docs');
  if (problems.length) {
    console.error(problems.join('\n'));
    process.exit(1);
  }
  console.log('links and anchors: all resolve');
}
