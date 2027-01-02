#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah
//
// The comparison page is written from data/comparison.json and docs/proof/comparison/results.json.
//   node scripts/comparison.mjs          write docs/guides/comparison.md
//   node scripts/comparison.mjs --check  fail when the page, a source, a date or the wording is wrong

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
export const PAGE = 'docs/guides/comparison.md';
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TOOLS = ['Semgrep', 'gitleaks', 'Trivy', 'CodeQL', 'dependency-cruiser', 'archfit', 'drift-analyzer', 'archy', 'MorphArch'];

const read = (root, file) => readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');
const json = (root, file) => (existsSync(path.join(root, file)) ? JSON.parse(read(root, file)) : null);

/** Claims that lack a source link or a date. */
export function unsourced(data) {
  const out = [];
  for (const tool of data?.tools ?? []) {
    if (!tool.facts?.length) out.push(`${tool.name}: no fact`);
    for (const fact of tool.facts ?? []) {
      if (!/^https:\/\//.test(fact.source ?? '')) out.push(`${tool.name}: "${fact.claim}" has no source link`);
      if (!DATE.test(fact.date ?? '')) out.push(`${tool.name}: "${fact.claim}" has no date`);
    }
    if (!tool.better?.trim()) out.push(`${tool.name}: no line on where it is better`);
  }
  return out;
}

/** "best" or "only" anywhere on the page or in the README comparison section. */
export function wording(text) {
  const out = [];
  if (/\bbest\b/i.test(text)) out.push('uses "best"');
  if (/\bonly\b/i.test(text)) out.push('uses "only"');
  return out;
}

const cell = (value) => (value === undefined || value === null ? 'NOT_MEASURED' : String(value));

export function page(data, results) {
  const lines = [
    '# Comparison',
    '',
    '<!-- summary: ArchSutra next to other tools: what each one found on the same code, where the other tool is better, and a source for every fact. -->',
    '',
    'Each tool below was read on its own page. The date is the day the fact was read. Counts come from `docs/proof/comparison/results.json`. Run time is reported and never blocks a change.',
    '',
    '## Where others are better',
    '',
    ...data.tools.map((t) => `- **${t.name}.** ${t.better}`),
    '',
    '## Measured overlap',
    '',
  ];
  if (!results) {
    lines.push('NOT_MEASURED. The scheduled comparison has not written results yet.', '');
  } else {
    lines.push(
      `Measured on ${String(results.generatedAt).slice(0, 10)} with ArchSutra ${results.archsutraVersion}. A finding matches when both tools name the same file and the lines are within 2. A unique finding is unreviewed, so it is not evidence that one tool is right. Trivy counts are secret and misconfiguration findings. Vulnerability matching needs a downloaded database and is NOT_MEASURED. dependency-cruiser counts circular-dependency hits. An import that ends in .js and points at a .ts file may not resolve, so a cycle can be missed.`,
      '',
      '| Target | Tool | Found by both | ArchSutra alone | Other tool alone | ArchSutra ms | Other tool ms |',
      '|---|---|---|---|---|---|---|',
    );
    for (const row of results.rows) {
      lines.push(`| ${row.target} | ${row.tool} | ${cell(row.both)} | ${cell(row.archsutraOnly)} | ${cell(row.otherOnly)} | ${cell(row.archsutraMs)} | ${cell(row.otherMs)} |`);
    }
    lines.push('');
  }
  lines.push('## Tools', '', '| Tool | Setup | Works offline | Licence | Measured |', '|---|---|---|---|---|');
  for (const t of data.tools) {
    const reason = results?.rows.find((r) => r.tool === t.name && r.reason)?.reason;
    const measured = t.compared ? (results?.rows.some((r) => r.tool === t.name && r.both !== undefined) ? 'yes' : `NOT_MEASURED${reason ? `: ${reason}` : ''}`) : `NOT_MEASURED: ${t.notMeasured}`;
    lines.push(`| ${t.name} | ${t.setup} | ${t.offline} | ${t.licence} | ${measured} |`);
  }
  lines.push('', '## Sources', '');
  for (const t of data.tools) for (const f of t.facts) lines.push(`- ${t.name}: ${f.claim} [source](${f.source}), read ${f.date}.`);
  lines.push('', 'Use the tools together. This page is not a score.', '');
  return lines.join('\n');
}

export function problems(root = ROOT) {
  const data = json(root, 'data/comparison.json');
  if (!data) return ['NOT_RUN: data/comparison.json is missing'];
  const out = unsourced(data);
  for (const name of TOOLS) if (!data.tools.some((t) => t.name === name)) out.push(`${name} is not listed`);
  const results = json(root, 'docs/proof/comparison/results.json');
  const want = page(data, results);
  if (!existsSync(path.join(root, PAGE))) out.push(`NOT_RUN: ${PAGE} is missing`);
  else if (read(root, PAGE) !== want) out.push(`${PAGE} differs from its data files`);
  const section = want.split('## Where others are better')[1]?.split('\n## ')[0] ?? '';
  if (section.split('\n').filter((l) => l.startsWith('- ')).length < data.tools.length) out.push('the "where others are better" section is empty');
  if (existsSync(path.join(root, PAGE))) out.push(...wording(read(root, PAGE)).map((w) => `${PAGE} ${w}`));
  const readme = read(root, 'README.md');
  const about = readme.split('## Compared with other tools')[1]?.split('\n## ')[0] ?? '';
  out.push(...wording(about).map((w) => `README comparison section ${w}`));
  if (!read(root, 'README.md').includes('(docs/guides/comparison.md)')) out.push('README does not link the comparison page');
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.includes('--check')) {
    const found = problems();
    for (const p of found) console.error(p);
    if (!found.length) console.log('comparison page matches its data');
    process.exit(found.length ? 1 : 0);
  }
  const data = JSON.parse(read(ROOT, 'data/comparison.json'));
  writeFileSync(path.join(ROOT, PAGE), page(data, json(ROOT, 'docs/proof/comparison/results.json')));
  console.log(`${PAGE} written`);
}
