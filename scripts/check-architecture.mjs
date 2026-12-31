#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah
//
// The module table on the Architecture page must list exactly the files in src/.

import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export function moduleDrift(page, files) {
  const listed = [...page.matchAll(/^\| `src\/([\w./-]+\.ts)` \|/gm)].map((m) => m[1]);
  if (!listed.length || !files.length) return ['NOT_RUN: no module table or no source files'];
  return [
    ...files.filter((f) => !listed.includes(f)).map((f) => `missing from the module table: src/${f}`),
    ...listed.filter((f) => !files.includes(f)).map((f) => `in the module table but not in src/: src/${f}`),
  ];
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
  const files = readdirSync(path.join(root, 'src'), { recursive: true }).map((f) => String(f).replace(/\\/g, '/')).filter((f) => f.endsWith('.ts'));
  const problems = moduleDrift(readFileSync(path.join(root, 'docs/architecture/overview.md'), 'utf8'), files);
  for (const p of problems) console.error(p);
  if (!problems.length) console.log(`module table lists all ${files.length} source files`);
  process.exit(problems.length ? 1 : 0);
}
