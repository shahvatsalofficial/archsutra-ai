// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah
//
// Open one issue per dependency advisory found on main. Pull requests are not blocked by
// advisories they did not add; dependency review covers what a pull request adds.
// Usage: node scripts/advisory-issues.mjs <npm-audit.json> [osv.sarif]
// Unreadable input is NOT_RUN and exits 1; it is never reported as "no advisories".

import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const ID = /^(GHSA(-[a-z0-9]{4}){3}|CVE-\d{4}-\d{4,}|(MAL|OSV)-[\w-]{1,40})$/;
// Text from a feed goes into an issue: no mentions, no markup.
const clean = (s) => String(s ?? '').replace(/[^\w .,:/()+-]/g, '').slice(0, 120);

export function fromNpmAudit(report) {
  if (!report || typeof report.vulnerabilities !== 'object' || report.error) throw new Error('not an npm audit report');
  const out = [];
  for (const v of Object.values(report.vulnerabilities)) {
    for (const via of v.via ?? []) {
      const id = typeof via === 'object' ? String(via.url ?? '').split('/').pop() : '';
      if (ID.test(id)) out.push({ ids: [id], detail: clean(`${via.name} ${via.severity}: ${via.title}`) });
    }
  }
  return out;
}

export function fromSarif(sarif) {
  if (!Array.isArray(sarif?.runs)) throw new Error('not a SARIF report');
  return sarif.runs.flatMap((run) => {
    const found = new Set((run.results ?? []).map((r) => r.ruleId));
    return (run.tool?.driver?.rules ?? [])
      .filter((rule) => found.has(rule.id))
      .map((rule) => ({
        ids: [rule.id, ...(rule.deprecatedIds ?? [])].filter((id) => ID.test(id)),
        detail: clean(rule.shortDescription?.text),
      }))
      .filter((a) => a.ids.length);
  });
}

/** One entry per advisory: aliases are merged, and advisories with an open issue are skipped. */
export function plan(advisories, openTitles) {
  const seen = new Set();
  const out = [];
  for (const a of advisories) {
    const known = a.ids.some((id) => seen.has(id) || openTitles.some((t) => t.includes(id)));
    for (const id of a.ids) seen.add(id);
    if (!known) out.push({ title: `Dependency advisory ${a.ids[0]}`, ids: a.ids, detail: a.detail });
  }
  return out;
}

export function main(files, gh = (args) => execFileSync('gh', args, { encoding: 'utf8' })) {
  const [audit, sarif] = files.map((f) => JSON.parse(readFileSync(f, 'utf8')));
  const advisories = [...fromNpmAudit(audit), ...(sarif ? fromSarif(sarif) : [])];
  const open = JSON.parse(gh(['issue', 'list', '--state', 'open', '--limit', '500', '--json', 'title'])).map((i) => i.title);
  const todo = plan(advisories, open);
  for (const t of todo) {
    gh(['issue', 'create', '--title', t.title, '--body', `${t.detail}\n\nIDs: ${t.ids.join(', ')}\nFound on main by the Security workflow.`]);
  }
  return todo.length;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    if (process.argv.length < 3) throw new Error('usage: advisory-issues.mjs <npm-audit.json> [osv.sarif]');
    console.log(`advisories: ${main(process.argv.slice(2))} new issue(s)`);
  } catch (e) {
    console.error(`NOT_RUN: ${e.message}`);
    process.exit(1);
  }
}
