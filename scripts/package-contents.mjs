#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah
// Fail when a change adds or removes a file in the npm package. Usage: package-contents.mjs <base-dir> <head-dir>
import { execSync } from 'node:child_process';

const files = (cwd) => JSON.parse(execSync('npm pack --dry-run --ignore-scripts --json', { cwd, encoding: 'utf8' }))[0].files.map((f) => f.path).sort();
const [base, head] = process.argv.slice(2);
const before = files(base);
const after = files(head);
const added = after.filter((f) => !before.includes(f));
const removed = before.filter((f) => !after.includes(f));
for (const f of added) console.error(`new in package: ${f}`);
for (const f of removed) console.error(`gone from package: ${f}`);
console.log(`${before.length} files before, ${after.length} after`);
process.exit(added.length || removed.length ? 1 : 0);
