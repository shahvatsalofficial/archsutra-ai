#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah
//
// Architecture page with the network blocked: committed SVG drawings load, and the page does not scroll sideways at 390 or 1440.

import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

const file = path.resolve(process.argv[2] ?? 'docs/architecture/overview.html');
const shots = process.env.SCREENSHOTS;
const problems = [];
if (!existsSync(file)) {
  console.error(`NOT_RUN: ${file} is missing`);
  process.exit(1);
}

const browser = await chromium.launch({ channel: 'chrome' });
try {
  for (const width of [390, 1440]) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, reducedMotion: 'reduce' });
    await context.route(/^https?:/, (route) => route.abort());
    const page = await context.newPage();
    await page.goto(pathToFileURL(file).href);
    const drawings = page.locator('figure.diagram img.theme-light');
    const count = await drawings.count();
    if (count < 7) problems.push(`architecture @${width}: ${count} drawings, expected 7`);
    for (let i = 0; i < count; i += 1) {
      const loaded = await drawings.nth(i).evaluate(async (el) => {
        el.scrollIntoView();
        if (!el.complete) await new Promise((resolve) => { el.addEventListener('load', resolve, { once: true }); el.addEventListener('error', resolve, { once: true }); });
        return el.naturalWidth > 0 && el.getAttribute('src')?.includes('diagrams/');
      });
      if (!loaded) problems.push(`architecture @${width}: drawing ${i + 1} did not load offline`);
    }
    const wide = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
    if (wide) problems.push(`architecture @${width}: page scrolls sideways`);
    if ((await page.locator('details summary').count()) < 7) problems.push(`architecture @${width}: text alternative missing`);
    if (shots) {
      mkdirSync(shots, { recursive: true });
      await page.screenshot({ path: path.join(shots, `architecture-${width}.png`) });
    }
    await context.close();
  }
} finally {
  await browser.close();
}
for (const problem of problems) console.error(problem);
if (!problems.length) console.log('architecture drawings load offline at 390 and 1440');
process.exit(problems.length ? 1 : 0);
