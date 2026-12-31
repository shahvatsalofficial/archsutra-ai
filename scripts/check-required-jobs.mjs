// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah
//
// A check that runs on a pull request must not download tools or files at run time:
// an outage elsewhere would block a safe change. Exit 1 if one does.

import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const banned = /\b(curl|wget)\b|\bnpx\s+(--yes|-y)\b/;

/** Lines of a pull request workflow that fetch something at run time. */
export function runtimeDownloads(text) {
  if (!/^\s+pull_request:/m.test(text)) return [];
  return text
    .split(/\r?\n/)
    .map((line, i) => ({ line: i + 1, text: line.trim() }))
    .filter((l) => !l.text.startsWith('#') && banned.test(l.text));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.github', 'workflows');
  const bad = readdirSync(dir)
    .filter((f) => /\.ya?ml$/.test(f))
    .flatMap((f) => runtimeDownloads(readFileSync(path.join(dir, f), 'utf8')).map((l) => `${f}:${l.line}: ${l.text}`));
  if (bad.length) {
    console.error(`Run-time downloads in pull request workflows:\n${bad.join('\n')}`);
    process.exit(1);
  }
  console.log('required jobs: no run-time downloads');
}
