#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah
//
// Files for AI assistants, built from data/facts.json, data/faq.json and the built docs:
// llms.txt, llms-full.txt, docs/index.md and the install section of AGENTS.md.
// Run after build-docs.mjs. Same input, same bytes.

import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
export const SITE = 'https://shahvatsalofficial.github.io/archsutra-ai';
const START = '<!-- facts:start -->';
const END = '<!-- facts:end -->';

const read = (file) => readFileSync(path.join(ROOT, file), 'utf8').replace(/\r\n/g, '\n');
const json = (file) => JSON.parse(read(file));

/** The Markdown source behind a built page: folder/index.html comes from folder/README.md. */
export const markdownFor = (page) => page.replace(/(^|\/)index\.html$/, '$1README.md').replace(/\.html$/, '.md');

/** Drop HTML comments. Repeat until stable so a nested opener cannot survive one pass. */
export function stripComments(text) {
  let out = text;
  for (let prev = ''; prev !== out;) {
    prev = out;
    out = out.replace(/<!--[\s\S]*?-->/g, '');
  }
  return out;
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', middot: '·', rarr: '→' };
const plain = (html) => {
  let out = html;
  for (let prev = ''; prev !== out;) {
    prev = out;
    out = out.replace(/<[^>]*>/g, ' ');
  }
  return out.replace(/&(amp|lt|gt|quot|middot|rarr);/g, (_m, e) => ENTITIES[e]).replace(/\s+/g, ' ').trim();
};

/** The home page has no Markdown source, so its copy is the visible text of its <main>. */
export function homeMarkdown(html) {
  const main = /<main[^>]*>([\s\S]*)<\/main>/.exec(html)?.[1];
  if (!main) throw new Error('docs/index.html has no <main>');
  const out = [];
  for (const [, tag, body] of main.matchAll(/<(h[1-4]|p|li|pre|summary|tr)\b[^>]*>([\s\S]*?)<\/\1>/g)) {
    if (tag === 'pre') out.push(`\`\`\`\n${plain(body.replace(/\n/g, '<br>'))}\n\`\`\``);
    else if (tag === 'tr') out.push(`- ${[...body.matchAll(/<t[hd][^>]*>([\s\S]*?)<\/t[hd]>/g)].map((c) => plain(c[1])).join(' | ')}`);
    else if (tag === 'li') out.push(`- ${plain(body)}`);
    else out.push(`${tag[0] === 'h' ? `${'#'.repeat(Number(tag[1]))} ` : ''}${plain(body)}`);
  }
  return `${out.join('\n\n')}\n`;
}

function llms(facts, faq, pages) {
  const list = (title, rows) => (rows.length ? [`## ${title}`, ...rows.map((p) => `- [${p.t}](${SITE}/${markdownFor(p.u)})`), ''] : []);
  const under = (folder) => pages.filter((p) => p.u.startsWith(folder));
  return [
    `# ${facts.name}`,
    '',
    `> ${facts.summary}`,
    '',
    `- Version: ${facts.version}`,
    `- License: ${facts.license}`,
    `- Offline: ${facts.offline ? 'yes' : 'no'}`,
    `- Run it: \`${facts.install}\``,
    `- Install the skills: \`${facts.installSkills}\``,
    `- Accuracy: ${facts.accuracy}`,
    '',
    '## What it does',
    ...facts.does.map((x) => `- ${x}`),
    '',
    '## What it does not do',
    ...facts.doesNot.map((x) => `- ${x}`),
    '',
    '## Common questions',
    ...faq.flatMap(([q, a]) => [`### ${q}`, a, '']),
    '## Home',
    `- [Home page](${SITE}/index.md)`,
    `- [Full text of the guides and handbook](${SITE}/llms-full.txt)`,
    '',
    ...list('Guides', under('guides/')),
    ...list('Handbook', under('handbook/')),
    ...list('Reference', pages.filter((p) => !/^(guides|handbook)\//.test(p.u))),
  ].join('\n');
}

function agentsSection(facts) {
  return [START, '## Install and use', '', `ArchSutra AI ${facts.version}, ${facts.license}. Runs offline.`, '', `- Audit: \`${facts.install}\``, `- Install the skills: \`${facts.installSkills}\``, END].join('\n');
}

/** Every generated file as [path, content]. */
export function generate() {
  const facts = json('data/facts.json');
  const faq = json('data/faq.json').entries.map((e) => [e.question, e.answer]);
  const pages = json('docs/search-index.json');
  const index = llms(facts, faq, pages);
  const full = [index, ...pages.filter((p) => /^(guides|handbook)\//.test(p.u)).map((p) => `\n---\n\nSource: ${SITE}/${markdownFor(p.u)}\n\n${stripComments(read(`docs/${markdownFor(p.u)}`))}`)].join('\n');
  const agents = read('AGENTS.md');
  const section = agentsSection(facts);
  const nextAgents = agents.includes(START) ? agents.replace(new RegExp(`${START}[\\s\\S]*?${END}`), () => section) : `${agents.trimEnd()}\n\n${section}\n`;
  return [
    ['llms.txt', index],
    ['docs/llms.txt', index],
    ['docs/llms-full.txt', full],
    ['docs/index.md', homeMarkdown(read('docs/index.html'))],
    ['AGENTS.md', nextAgents],
  ];
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const files = generate();
  for (const [file, content] of files) writeFileSync(path.join(ROOT, file), content);
  console.log(`AI files written: ${files.map(([f]) => f).join(', ')}`);
}
