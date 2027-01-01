// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah
//
// Fixable High or Critical vulnerabilities in an image scan (grype JSON).
// Usage: node scripts/image-vulns.mjs head.json [base.json]
// With a base, only findings that are new compared with it count. Exit 1 on findings or NOT_RUN.

import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export function fixable(report) {
  if (!Array.isArray(report?.matches)) throw new Error('not a grype report');
  return report.matches
    .filter((m) => ['High', 'Critical'].includes(m.vulnerability?.severity) && m.vulnerability?.fix?.state === 'fixed')
    .map((m) => `${m.vulnerability.id} ${m.artifact?.name}`);
}

export function newFindings(head, base) {
  const known = new Set(base ? fixable(base) : []);
  return [...new Set(fixable(head))].filter((f) => !known.has(f)).sort();
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [head, base] = process.argv.slice(2).map((f) => JSON.parse(readFileSync(f, 'utf8')));
    const found = newFindings(head, base);
    if (found.length) {
      console.error(`Fixable High or Critical${base ? ' new in this change' : ''}:\n${found.join('\n')}`);
      process.exit(1);
    }
    console.log('image scan: no fixable High or Critical finding');
  } catch (error) {
    console.error(`NOT_RUN: ${error.message}`);
    process.exit(1);
  }
}
