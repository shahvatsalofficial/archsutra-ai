#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah
// Apply .github/rulesets/ to the repository. Needs an admin login in gh. Then run check-repo-settings.
import { api, liveRuleset, load } from './check-repo-settings.mjs';

const repo = process.env.REPO ?? 'shahvatsalofficial/archsutra-ai';
for (const file of ['main.json', 'tags.json']) {
  const want = load(file);
  const live = liveRuleset(repo, want.name);
  api(repo, live ? `rulesets/${live.id}` : 'rulesets', live ? 'PUT' : 'POST', want);
  console.log(`applied ${file}`);
}
for (const [endpoint, want] of Object.entries(load('settings.json'))) {
  // immutable-releases takes no body: PUT turns it on.
  api(repo, endpoint, 'PUT', endpoint === 'immutable-releases' ? undefined : want);
  console.log(`applied ${endpoint}`);
}
