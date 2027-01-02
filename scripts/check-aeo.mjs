#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah
//
// FAQ answers stay short, dated, free of hype, and every number in them is in a data file.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { END, START, loadFaq, words } from './faq.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const IDS = ['what-is', 'free', 'offline', 'data-leaves', 'vs-rivals', 'install', 'limits'];
const HYPE = /\b(best|only|revolutionary|seamless|ultimate|guaranteed|unbeatable|world-class|cutting-edge|game-changing)\b/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const read = (root, file) => readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');

/** Numbers that appear in the committed data files, including whole percents of rates between 0 and 1. */
export function knownNumbers(root = ROOT) {
  const files = ['package.json', 'data/facts.json', 'data/comparison.json', 'docs/proof/benchmarks.json', 'docs/proof/comparison/results.json', 'docs/proof/eval-results.json', 'docs/proof/realworld/summary.json', 'docs/proof/realworld/summary-holdout.json', 'docs/proof/realworld/summary-holdout2.json'];
  const known = new Set();
  const add = (n) => {
    known.add(String(n));
    if (typeof n === 'number' && n > 0 && n <= 1) known.add(String(Math.round(n * 100)));
  };
  const walk = (value) => {
    if (typeof value === 'number') add(value);
    else if (typeof value === 'string') for (const n of value.match(/\d+(?:\.\d+)?/g) ?? []) known.add(n);
    else if (Array.isArray(value)) value.forEach(walk);
    else if (value && typeof value === 'object') Object.values(value).forEach(walk);
  };
  for (const file of files) if (existsSync(path.join(root, file))) walk(JSON.parse(read(root, file)));
  return known;
}

export function problems(root = ROOT) {
  if (!existsSync(path.join(root, 'data', 'faq.json'))) return ['NOT_RUN: data/faq.json is missing'];
  const faq = loadFaq(root);
  const out = [];
  if (!DATE.test(faq.updated ?? '')) out.push('faq.json has no updated date');
  const entries = faq.entries ?? [];
  if (entries.length < 15 || entries.length > 30) out.push(`faq.json has ${entries.length} entries`);
  for (const id of IDS) if (!entries.some((e) => e.id === id)) out.push(`missing id ${id}`);
  const known = knownNumbers(root);
  for (const entry of entries) {
    if (!DATE.test(entry.date ?? '')) out.push(`${entry.id}: missing date`);
    const count = words(entry.answer ?? '');
    if (count < 40 || count > 60) out.push(`${entry.id}: first paragraph is ${count} words`);
    if (HYPE.test(`${entry.question} ${entry.answer}`)) out.push(`${entry.id}: hype wording`);
    for (const n of (entry.answer ?? '').match(/\d+(?:\.\d+)?/g) ?? []) if (!known.has(n)) out.push(`${entry.id}: ${n} is not in a data file`);
    if (entry.page) {
      const file = `docs/questions/${entry.id}.md`;
      if (!existsSync(path.join(root, file))) out.push(`NOT_RUN: ${file} is missing`);
      else {
        const page = read(root, file);
        if (!page.startsWith(`# ${entry.question}\n`)) out.push(`${file}: question is not the heading`);
        if (!page.includes(entry.answer)) out.push(`${file}: answer is not on the page`);
        if (!page.includes('|')) out.push(`${file}: no table`);
        if (!/\]\(https?:\/\//.test(page) && !/\]\(\.\.\//.test(page)) out.push(`${file}: no source link`);
      }
    }
  }
  const rivals = entries.find((e) => e.id === 'vs-rivals');
  const results = existsSync(path.join(root, 'docs/proof/comparison/results.json')) ? JSON.parse(read(root, 'docs/proof/comparison/results.json')) : null;
  const better = results?.rows.find((r) => r.otherOnly > 0);
  if (!better) out.push('NOT_RUN: comparison results have no row where another tool found more');
  else if (!rivals?.answer.includes(String(better.otherOnly)) || !rivals.answer.includes(better.tool)) out.push('vs-rivals does not name a row where the other tool found more');
  const readme = read(root, 'README.md');
  const block = readme.includes(START) ? readme.slice(readme.indexOf(START), readme.indexOf(END)) : '';
  for (const entry of entries) if (!block.includes(entry.answer)) out.push(`README is missing the answer for ${entry.id}`);
  const llms = existsSync(path.join(root, 'docs/llms-full.txt')) ? read(root, 'docs/llms-full.txt') : '';
  for (const entry of entries) if (!llms.includes(entry.answer)) out.push(`llms-full.txt is missing the answer for ${entry.id}`);
  const home = existsSync(path.join(root, 'docs/index.html')) ? read(root, 'docs/index.html') : '';
  for (const entry of entries) {
    if (!home.includes(entry.answer.replace(/&/g, '&amp;')) && !home.includes(entry.answer)) out.push(`home FAQ is missing ${entry.id}`);
  }
  if (home && !home.includes('"@type":"FAQPage"')) out.push('home page has no FAQPage data');
  if (existsSync(path.join(root, 'docs/questions'))) {
    for (const name of readdirSync(path.join(root, 'docs/questions')).filter((f) => f.endsWith('.html'))) {
      const html = read(root, `docs/questions/${name}`);
      if (!html.includes('"@type":"FAQPage"')) out.push(`${name}: no FAQPage data`);
    }
  }
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const found = problems();
  for (const p of found) console.error(p);
  if (!found.length) console.log('FAQ answers match their data');
  process.exit(found.length ? 1 : 0);
}
