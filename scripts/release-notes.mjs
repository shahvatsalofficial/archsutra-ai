#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah
//
// The CHANGELOG section of one release, for the GitHub release. It must tell users what changed for them.
// Usage: node scripts/release-notes.mjs vX.Y.Z

import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const HEADING = '### What changed for you';

export function releaseNotes(changelog, tag) {
  const version = /^v(\d+\.\d+\.\d+)$/.exec(tag)?.[1];
  if (!version) throw new Error(`release tag ${tag} is not vX.Y.Z`);
  const sections = changelog.replace(/\r\n/g, '\n').split(/^## /m);
  const section = sections.find((s) => s.startsWith(`${version} `) || s.startsWith(`${version}\n`));
  if (!section) throw new Error(`CHANGELOG.md has no section for ${version}`);
  const forYou = section.split(`${HEADING}\n`)[1]?.split(/^### /m)[0] ?? '';
  if (!/^- \S/m.test(forYou)) throw new Error(`the ${version} notes need "${HEADING}" with at least one bullet`);
  return section.slice(section.indexOf('\n') + 1).trim();
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(releaseNotes(readFileSync('CHANGELOG.md', 'utf8'), process.argv[2] ?? ''));
}
