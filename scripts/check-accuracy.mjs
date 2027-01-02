#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah
//
// Fail when precision or recall on the labeled fixtures is below docs/proof/accuracy-floors.json.

import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export function belowFloor(totals, floors) {
  const out = [];
  for (const [name, got, min] of [['precision', totals?.precision, floors?.fixturePrecision], ['recall', totals?.recall, floors?.fixtureRecall]]) {
    if (typeof got !== 'number' || typeof min !== 'number') out.push(`NOT_RUN: no ${name} result or floor`);
    else if (got < min) out.push(`fixture ${name} ${got} is below the floor ${min}`);
  }
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { evaluate } = await import('./eval.mjs');
  const floors = JSON.parse(readFileSync(new URL('../docs/proof/accuracy-floors.json', import.meta.url), 'utf8'));
  const problems = belowFloor((await evaluate()).totals, floors);
  for (const p of problems) console.error(p);
  if (!problems.length) console.log('fixture precision and recall meet the floors');
  process.exit(problems.length ? 1 : 0);
}
