#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah
//
// Writes the FAQ page, one page per entry marked page, and the README FAQ block, all from data/faq.json.

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { END, START, loadFaq, readmeBlock } from './faq.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const json = (file) => JSON.parse(readFileSync(path.join(ROOT, file), 'utf8'));

function table(entry) {
  const results = json('docs/proof/comparison/results.json');
  const speed = json('docs/proof/benchmarks.json');
  if (entry.id === 'vs-rivals') {
    return [
      '| Target | Tool | Found by both | ArchSutra alone | Other tool alone |',
      '|---|---|---|---|---|',
      ...results.rows.filter((r) => r.both !== undefined).map((r) => `| ${r.target} | ${r.tool} | ${r.both} | ${r.archsutraOnly} | ${r.otherOnly} |`),
    ];
  }
  if (entry.id === 'limits' || entry.id === 'what-is') {
    return [
      '| Case | Files scanned | Truncated |',
      '|---|---|---|',
      ...speed.rows.map((r) => `| ${r.label} | ${r.filesScanned} | ${r.truncated ? 'yes' : 'no'} |`),
    ];
  }
  const hold = json('docs/proof/realworld/summary-holdout2.json');
  return [
    '| Measure | Value | Labeled findings |',
    '|---|---|---|',
    `| Precision, later batch | ${Math.round(hold.overall.precision * 100)}% | ${hold.overall.labeled} |`,
    `| Worth acting on | ${Math.round(hold.actionable.rate * 100)}% | ${hold.actionable.labeled} |`,
  ];
}

export function questionPage(entry) {
  return [
    `# ${entry.question}`,
    '',
    `<!-- summary: ${entry.answer.slice(0, 140)} -->`,
    '',
    entry.answer,
    '',
    `Updated ${entry.date}.`,
    '',
    '## Numbers',
    '',
    ...table(entry),
    '',
    '## Sources',
    '',
    ...entry.sources.map((s) => `- [${s.title}](${s.href})`),
    '',
  ].join('\n');
}

export function faqPage(faq) {
  return [
    '# Questions and short answers',
    '',
    '<!-- summary: Short answers to the questions people ask before they install ArchSutra AI. -->',
    '',
    `Updated ${faq.updated}. Each answer comes from data/faq.json.`,
    '',
    ...faq.entries.flatMap((e) => [`## ${e.question}`, '', e.answer, '', e.page ? `[Open this question](questions/${e.id}.md)` : '', ''].filter((line, i, all) => line !== '' || all[i - 1] !== '')),
  ].join('\n');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const faq = loadFaq();
  mkdirSync(path.join(ROOT, 'docs', 'questions'), { recursive: true });
  writeFileSync(path.join(ROOT, 'docs', 'faq.md'), faqPage(faq));
  for (const entry of faq.entries.filter((e) => e.page)) writeFileSync(path.join(ROOT, 'docs', 'questions', `${entry.id}.md`), questionPage(entry));
  const readme = readFileSync(path.join(ROOT, 'README.md'), 'utf8').replace(/\r\n/g, '\n');
  const block = readmeBlock(faq);
  const next = readme.includes(START) ? readme.replace(new RegExp(`${START}[\\s\\S]*?${END}`), () => block) : readme.replace(/## FAQ\n[\s\S]*?(?=\nCreated by )/, `${block}\n`);
  writeFileSync(path.join(ROOT, 'README.md'), next);
  console.log('FAQ pages and README written');
}
