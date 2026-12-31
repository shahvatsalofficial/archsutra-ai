#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah
// Apply .github/rulesets/ to the repository. A dry run unless --apply is given.
// Writing needs an admin login in gh. Then run check-repo-settings.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { api, liveRuleset, load } from './check-repo-settings.mjs';

// These endpoints take no body: PUT turns the feature on.
const NO_BODY = new Set(['immutable-releases', 'vulnerability-alerts', 'automated-security-fixes', 'private-vulnerability-reporting']);

export function apply(repo, write, call = api, find = liveRuleset, log = console.log) {
  for (const file of ['main.json', 'tags.json']) {
    const want = load(file);
    if (write) {
      const live = find(repo, want.name);
      call(repo, live ? `rulesets/${live.id}` : 'rulesets', live ? 'PUT' : 'POST', want);
    }
    log(`${write ? 'applied' : 'would apply'} ${file}`);
  }
  for (const [endpoint, want] of Object.entries(load('settings.json'))) {
    // The repository itself ("") is changed with PATCH.
    if (write) call(repo, endpoint, endpoint ? 'PUT' : 'PATCH', NO_BODY.has(endpoint) ? undefined : want);
    log(`${write ? 'applied' : 'would apply'} ${endpoint || 'repository security settings'}`);
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const write = process.argv.includes('--apply');
  apply(process.env.REPO ?? 'shahvatsalofficial/archsutra-ai', write);
  if (!write) console.log('Dry run. Nothing was changed. Use --apply to write.');
}
