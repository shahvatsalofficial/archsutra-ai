#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah
//
// Mermaid fences in the docs are drawn once to docs/assets/diagrams/<hash>.svg and committed, so the
// site loads no script from anywhere. A diagram is drawn again only when its source changes.
//   node scripts/diagrams.mjs           draw missing diagrams and delete unused ones (needs Chrome)
//   node scripts/diagrams.mjs --check   fail when a diagram is missing or unused (no browser)

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const DOCS = path.join(ROOT, 'docs');
export const DIR = path.join(DOCS, 'assets', 'diagrams');

export const diagramId = (code) => createHash('sha256').update(code.replace(/\r\n/g, '\n').trim()).digest('hex').slice(0, 16);

const THEMES = {
  '': { background: '#ffffff', primaryColor: '#eceafd', primaryTextColor: '#15181e', primaryBorderColor: '#4338ca', lineColor: '#565e6e', secondaryColor: '#f2f3f8', tertiaryColor: '#ffffff', edgeLabelBackground: '#ffffff', textColor: '#15181e', noteBkgColor: '#f2f3f8', noteTextColor: '#15181e' },
  '-dark': { background: '#131820', primaryColor: '#1f2340', primaryTextColor: '#e8ebf2', primaryBorderColor: '#a5a8ff', lineColor: '#a2abbb', secondaryColor: '#1a202a', tertiaryColor: '#131820', edgeLabelBackground: '#131820', textColor: '#e8ebf2', noteBkgColor: '#1a202a', noteTextColor: '#e8ebf2' },
};

/** Every mermaid fence in the Markdown under docs/, keyed by id. */
export function sources(dir = DOCS) {
  const out = new Map();
  for (const file of readdirSync(dir, { recursive: true }).map(String).filter((f) => f.endsWith('.md') && !/^sample-report/.test(f)).sort()) {
    const text = readFileSync(path.join(dir, file), 'utf8').replace(/\r\n/g, '\n');
    for (const [, code] of text.matchAll(/^```mermaid\n([\s\S]*?)^```/gm)) out.set(diagramId(code), code.trim());
  }
  return out;
}

const names = (ids) => [...ids].flatMap((id) => Object.keys(THEMES).map((t) => `${id}${t}.svg`));

export function diagramDrift(ids, files) {
  const wanted = names(ids);
  return [...wanted.filter((f) => !files.includes(f)).map((f) => `not drawn: ${f}`), ...files.filter((f) => !wanted.includes(f)).map((f) => `unused: ${f}`)];
}

async function draw(missing) {
  const { chromium } = await import('playwright-core');
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const page = await browser.newPage();
    // Nothing may be fetched while drawing.
    await page.route(/^https?:/, (route) => route.abort());
    await page.setContent('<!doctype html><body></body>');
    await page.addScriptTag({ path: path.join(ROOT, 'node_modules', 'mermaid', 'dist', 'mermaid.min.js') });
    for (const [id, code] of missing) {
      for (const [suffix, themeVariables] of Object.entries(THEMES)) {
        const svg = await page.evaluate(async ({ name, source, vars }) => {
          globalThis.mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme: 'base', htmlLabels: false, flowchart: { htmlLabels: false }, deterministicIds: true, deterministicIDSeed: name, fontFamily: 'Arial, Helvetica, sans-serif', themeVariables: vars });
          const { svg: drawn } = await globalThis.mermaid.render(name, source);
          const parsed = new DOMParser().parseFromString(drawn, 'image/svg+xml');
          if (parsed.querySelector('parsererror')) throw new Error('diagram SVG did not parse');
          const el = parsed.documentElement;
          const [, , width, height] = el.getAttribute('viewBox').split(/\s+/).map(Number);
          // An <img> needs its own size.
          el.setAttribute('width', String(Math.ceil(width)));
          el.setAttribute('height', String(Math.ceil(height)));
          el.removeAttribute('style');
          return new XMLSerializer().serializeToString(el);
        }, { name: `d${id}${suffix}`, source: code, vars: themeVariables });
        writeFileSync(path.join(DIR, `${id}${suffix}.svg`), `${svg}\n`);
      }
    }
  } finally {
    await browser.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const all = sources();
  mkdirSync(DIR, { recursive: true });
  if (process.argv.includes('--check')) {
    const problems = diagramDrift(all.keys(), readdirSync(DIR));
    for (const p of problems) console.error(p);
    if (!problems.length) console.log(`${all.size} diagrams drawn`);
    process.exit(problems.length ? 1 : 0);
  }
  for (const file of readdirSync(DIR)) if (!names(all.keys()).includes(file)) rmSync(path.join(DIR, file));
  const missing = [...all].filter(([id]) => names([id]).some((f) => !existsSync(path.join(DIR, f))));
  if (missing.length) await draw(missing);
  console.log(`diagrams: ${missing.length} drawn, ${all.size} in total`);
}
