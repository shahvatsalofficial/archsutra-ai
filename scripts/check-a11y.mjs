// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah
//
// axe on every built page at 390 px and 1440 px, with the installed Chrome. No network is used.
// Usage: node scripts/check-a11y.mjs [dir]   Exit 1 on a serious or critical violation, or NOT_RUN.

import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import AxeBuilder from '@axe-core/playwright';
import { chromium } from 'playwright-core';
import { pages } from './check-links.mjs';

const dir = path.resolve(process.argv[2] ?? 'docs');
const shots = process.env.SCREENSHOTS;
// "1/4" checks a quarter of the pages, for a slow machine.
const [part, parts] = (process.argv[3] ?? '1/1').split('/').map(Number);
const list = pages(dir).filter((_file, i) => i % parts === part - 1);
if (!list.length) {
  console.error(`NOT_RUN: no HTML pages in ${dir}`);
  process.exit(1);
}
const browser = await chromium.launch({ channel: 'chrome' });
const problems = [];
try {
  for (const width of [390, 1440]) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: 'reduce' });
    await context.route(/^https?:/, (route) => route.abort());
    const page = await context.newPage();
    for (const file of list) {
      await page.goto(pathToFileURL(path.join(dir, file)).href);
      const { violations } = await new AxeBuilder({ page }).analyze();
      for (const v of violations.filter((x) => x.impact === 'serious' || x.impact === 'critical')) {
        problems.push(`${file} @${width}: ${v.id} (${v.nodes.length}) ${v.nodes[0].target.join(' ')}`);
      }
      if (shots && file === 'index.html') {
        mkdirSync(shots, { recursive: true });
        await page.screenshot({ path: path.join(shots, `index-${width}.png`) });
      }
    }
    await context.close();
  }
} finally {
  await browser.close();
}
if (problems.length) {
  console.error(problems.join('\n'));
  process.exit(1);
}
console.log(`axe: ${list.length} pages at 390 and 1440 px, no serious or critical violation`);
