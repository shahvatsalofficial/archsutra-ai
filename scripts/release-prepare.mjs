#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah
//
// npm run release:prepare <version>: writes the new version everywhere it is pinned, then rebuilds docs.

import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const VERSION = /^\d+\.\d+\.\d+$/;
const NUM = String.raw`\d+\.\d+\.\d+`;

/** Files that describe old releases on purpose, plus generated output. */
const HISTORY =
  /^(CHANGELOG\.md|package(-lock)?\.json|test\/|editors\/|node_modules\/|reports\/|docs\/(proof|compatibility|decisions|releases|sample-report)\/)|(13-trust-and-assurance|15-supply-chain-and-release)\.md$|\.html$|search-index\.json$/;
const TEXT = /\.(md|txt|ya?ml|json|rb|cff)$|^templates\/pre-commit$/;
/** Only these workflows carry our own version. */
const OWN_WORKFLOWS = /^\.github\/workflows\/(weekly-audit|archsutra-reusable)\.yml$/;

const PINS = [
  new RegExp(String.raw`(archsutra-ai@|archsutra-ai-|archsutra-reusable\.yml@v|Pin \x60@|at \x60v|Tag \x60v|AI\*\* \(v)${NUM}`, 'g'),
  new RegExp(String.raw`^(## (?:2\. Host matrix|6\. Known gaps) \()${NUM}`, 'gm'),
];
const FIELDS = new RegExp(String.raw`^(\s*(?:version|default|"version"|PackageVersion):\s*"?)${NUM}`, 'gm');
const hasFields = (file) => OWN_WORKFLOWS.test(file) || /^(examples|packaging)\/|^CITATION\.cff$/.test(file);

export const pinned = (file) => TEXT.test(file) && !HISTORY.test(file) && (!file.startsWith('.github/workflows/') || OWN_WORKFLOWS.test(file));

/** The text with every pinned version set to <version>. */
export function pin(file, text, version) {
  let out = text;
  for (const pattern of PINS) out = out.replace(pattern, `$1${version}`);
  if (hasFields(file)) out = out.replace(FIELDS, `$1${version}`);
  return out;
}

/** Files that still pin another version. */
export const stale = (files, version) => files.filter(([file, text]) => pinned(file) && pin(file, text, version) !== text).map(([file]) => file);

/** Every change for a release, as [file, newText]. */
export function prepare(files, version, date) {
  if (!VERSION.test(version)) throw new Error('version must be digits and dots, such as 1.2.3');
  const from = JSON.parse(new Map(files).get('package.json')).version;
  const out = [];
  for (const [file, text] of files) {
    let next = pinned(file) ? pin(file, text, version) : text;
    if (file === 'package.json' || file === 'package-lock.json') {
      // The first one (package) or two (lock) "version" fields are ours; dependencies come later.
      for (let i = 0; i < (file === 'package.json' ? 1 : 2); i += 1) next = next.replace(`"version": "${from}"`, `"version": "${version}"`);
    }
    if (file === 'llms.txt' && !next.includes(`\`${version}\``)) next = next.replace(`and \`${from}\`)`, `\`${from}\`, and \`${version}\`)`);
    if (file === 'CITATION.cff') next = next.replace(/^date-released: .*$/m, `date-released: ${date}`);
    if (file === 'CHANGELOG.md' && !next.includes(`## ${version}`)) next = next.replace(/^## Unreleased\s*$/m, `## Unreleased\n\n## ${version} - ${date}`);
    if (file.endsWith('09-compatibility-and-roadmap.md') && !next.includes(`| ${version} (done) |`)) {
      const rows = [...next.matchAll(/^\| \d+\.\d+\.\d+ \(done\) \|.*$/gm)];
      const last = rows.at(-1);
      if (last) {
        const end = last.index + last[0].length;
        next = `${next.slice(0, end)}\n| ${version} (done) | See CHANGELOG.md | \`npm test\` |${next.slice(end)}`;
      }
    }
    if (next !== text) out.push([file, next]);
  }
  return out;
}

export function repoFiles(root = ROOT) {
  return execFileSync('git', ['ls-files'], { cwd: root, encoding: 'utf8' })
    .split('\n')
    .filter((f) => TEXT.test(f))
    .map((f) => [f, readFileSync(path.join(root, f), 'utf8')]);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const version = process.argv[2] ?? '';
  const changes = prepare(repoFiles(), version, new Date().toISOString().slice(0, 10));
  for (const [file, text] of changes) writeFileSync(path.join(ROOT, file), text);
  console.log(`release:prepare ${version}: ${changes.length} file(s) updated`);
  for (const script of ['build-charts.mjs', 'build-docs.mjs']) execFileSync(process.execPath, [path.join(ROOT, 'scripts', script)], { cwd: ROOT, stdio: 'inherit' });
}
