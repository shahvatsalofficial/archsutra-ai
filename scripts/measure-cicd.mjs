// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah

// Run the CI/CD pack over real workflow, Dockerfile and compose files and report how often each rule fires.
// Usage: node scripts/measure-cicd.mjs <root> [--samples 3]
// The numbers are fire counts, not precision. Precision needs a human to read the samples this prints.

import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { CICD_RULES, isCicdFile, scanCicd } from '../dist/pack-cicd.js';

const root = path.resolve(process.argv[2] ?? '.');
const samples = Number(process.argv[process.argv.indexOf('--samples') + 1]) || 3;
const skip = new Set(['node_modules', '.git', 'graphify-out', 'steering', 'dist', 'fixtures', 'test', 'tests']);

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    if (skip.has(name)) continue;
    const p = path.join(dir, name);
    let st;
    try { st = statSync(p); } catch { continue; }
    if (st.isDirectory()) yield* walk(p);
    else if (st.size < 512 * 1024) yield p;
  }
}

const files = [...walk(root)].filter((f) => isCicdFile(path.relative(root, f).split(path.sep).join('/')));
const byRule = new Map();
const filesWithHit = new Map();
for (const abs of files) {
  const rel = path.relative(root, abs).split(path.sep).join('/');
  const lines = readFileSync(abs, 'utf8').split(/\r?\n/);
  for (const h of scanCicd(rel, lines)) {
    const list = byRule.get(h.rule) ?? [];
    list.push({ rel, ...h });
    byRule.set(h.rule, list);
    const set = filesWithHit.get(h.rule) ?? new Set();
    set.add(rel);
    filesWithHit.set(h.rule, set);
  }
}
const counts = (re) => files.filter((f) => re.test(f)).length;
console.log(`Scanned ${files.length} files (${counts(/\.github[\\/]/)} workflow/action, ${counts(/(?:^|[\\/])Dockerfile(?:\.[\w.-]+)?$|\.dockerfile$/i)} Dockerfile, ${counts(/compose/)} compose, ${counts(/gitlab|azure|Jenkins|circleci|bitbucket|travis/)} other CI).`);
for (const id of Object.keys(CICD_RULES)) {
  const hits = byRule.get(id) ?? [];
  console.log(`\n${id}  ${CICD_RULES[id].title}\n  hits ${hits.length} in ${filesWithHit.get(id)?.size ?? 0} file(s)`);
  for (const h of hits.slice(0, samples)) console.log(`    ${h.rel}:${h.line}  ${h.excerpt}`);
}
