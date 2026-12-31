// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah
//
// ci-gate-checks.json must name exactly the checks that pull request workflows create.
// Exit 1 on a missing or unknown name.

import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parse } from 'yaml';

const IGNORE = new Set(['ci-gate', 'automerge', 'package-contents']);

function combos(matrix) {
  const { include = [], exclude = [], ...axes } = matrix;
  const keys = Object.keys(axes);
  let out = keys.reduce((acc, k) => acc.flatMap((c) => axes[k].map((v) => ({ ...c, [k]: v }))), keys.length ? [{}] : []);
  out = out.filter((c) => !exclude.some((e) => Object.entries(e).every(([k, v]) => c[k] === v)));
  for (const extra of include) {
    const match = out.filter((c) => keys.every((k) => !(k in extra) || c[k] === extra[k]));
    if (match.length) for (const c of match) Object.assign(c, extra);
    else out.push({ ...extra });
  }
  return { keys, list: out };
}

/** Check names a workflow creates on a pull request. A reusable workflow call ends in " / *". */
export function checkNames(text) {
  const doc = parse(text);
  const on = doc.on;
  const onPr = on === 'pull_request' || (Array.isArray(on) ? on.includes('pull_request') : Object.hasOwn(on ?? {}, 'pull_request'));
  if (!onPr) return [];
  return Object.entries(doc.jobs).flatMap(([id, job]) => {
    if (/^\s*github\.event_name\s*!=\s*'pull_request'\s*$/.test(job.if ?? '')) return [];
    const name = job.name ?? id;
    if (job.uses) return [`${name} / *`];
    if (!job.strategy?.matrix) return [name];
    const { keys, list } = combos(job.strategy.matrix);
    return list.map((c) =>
      name.includes('${{') ? name.replace(/\$\{\{\s*matrix\.([\w-]+)\s*\}\}/g, (_, k) => c[k]) : `${name} (${keys.map((k) => c[k]).join(', ')})`,
    );
  });
}

export function compare(listed, actual) {
  const names = actual.filter((n) => !IGNORE.has(n));
  const matches = (l, a) => (a.endsWith(' / *') ? l.startsWith(a.slice(0, -1)) : l === a);
  return [
    ...names.filter((a) => !listed.some((l) => matches(l, a))).map((a) => `missing from ci-gate-checks.json: ${a}`),
    ...listed.filter((l) => !names.some((a) => matches(l, a))).map((l) => `listed but no job creates it: ${l}`),
  ];
}

export function run(root) {
  const dir = path.join(root, '.github', 'workflows');
  const actual = readdirSync(dir).filter((f) => /\.ya?ml$/.test(f)).flatMap((f) => checkNames(readFileSync(path.join(dir, f), 'utf8')));
  const listed = JSON.parse(readFileSync(path.join(root, '.github', 'rulesets', 'ci-gate-checks.json'), 'utf8'));
  return compare(listed, actual);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const problems = run(path.join(path.dirname(fileURLToPath(import.meta.url)), '..'));
  if (problems.length) {
    console.error(problems.join('\n'));
    process.exit(1);
  }
  console.log('gate list matches the pull request jobs');
}
