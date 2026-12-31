#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah
//
// The manual path for pull requests and auto-merge. Needs a signed-in gh.
// Usage: npm run maintain -- <merge|close|rebase|revert> <pr-number>
//        npm run maintain -- <stop|restart>

import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { STOP_PREFIX } from './safety-net.mjs';

const byNumber = {
  merge: (n) => ['pr', 'merge', n, '--squash'],
  close: (n) => ['pr', 'close', n],
  rebase: (n) => ['pr', 'comment', n, '--body', '@dependabot rebase'],
  revert: (n) => ['pr', 'revert', n],
};
export const COMMANDS = [...Object.keys(byNumber), 'stop', 'restart'];

export function maintain(verb, number, gh = (args) => execFileSync('gh', args, { encoding: 'utf8' })) {
  if (Object.hasOwn(byNumber, verb)) {
    if (!/^[1-9]\d{0,9}$/.test(number ?? '')) throw new Error(`${verb} needs a pull request number`);
    return gh(byNumber[verb](number));
  }
  if (verb === 'stop') return gh(['variable', 'set', 'AUTOMERGE_ENABLED', '--body', 'false']);
  if (verb === 'restart') {
    gh(['variable', 'set', 'AUTOMERGE_ENABLED', '--body', 'true']);
    const open = JSON.parse(gh(['issue', 'list', '--state', 'open', '--limit', '500', '--json', 'number,title']));
    for (const i of open.filter((x) => x.title.startsWith(STOP_PREFIX))) gh(['issue', 'close', String(i.number)]);
    return 'restarted';
  }
  throw new Error(`unknown command; use one of: ${COMMANDS.join(', ')}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    console.log(maintain(process.argv[2], process.argv[3]));
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
