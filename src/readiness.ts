// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah

import { access } from 'node:fs/promises';
import path from 'node:path';
import type { ArchMap, Corpus, ScoreEntry } from './types.js';

const UNSEEN = 'Needs runtime, load, data or billing evidence the static scan cannot observe. Use the architecture-audit skill; see the roadmap in docs/handbook/09-compatibility-and-roadmap.md.';

function unseen(category: string): ScoreEntry {
  return { category, rating: 'not assessed', rules: 0, confidence: 'none', basis: UNSEEN };
}

function has(corpus: Corpus, re: RegExp): boolean {
  return corpus.files.some((file) => re.test(file.rel));
}

/** Static hints only. A rating here is not a load test, an SLO, or a cloud bill. */
export async function readinessEntries(corpus: Corpus, map: ArchMap): Promise<ScoreEntry[]> {
  const code = corpus.files.some((file) => /\.(ts|tsx|js|jsx|mjs|cjs|py|go|java|kt|cs|rs|php|rb|swift|dart)$/.test(file.ext));
  const ci = has(corpus, /(^|\/)\.github\/workflows\/|(^|\/)Jenkinsfile$|(^|\/)\.gitlab-ci\.yml$|(^|\/)azure-pipelines\.yml$/);
  const tests = has(corpus, /(^|\/)(test|tests|__tests__)\/|\.(test|spec)\.[cm]?[jt]sx?$|_test\.(go|py|rs)$/i);
  let reliability: ScoreEntry;
  if (!code) reliability = { category: 'Reliability', rating: 'not assessed', rules: 0, confidence: 'none', basis: 'No source files recognised.' };
  else if (ci && tests) reliability = { category: 'Reliability', rating: 'adequate', rules: 2, confidence: 'low', basis: 'CI config and test files are present. Incidents and uptime are not visible from source.' };
  else if (!ci) reliability = { category: 'Reliability', rating: 'weak', rules: 1, confidence: 'low', basis: 'No CI config found. Runtime reliability is still not measured.' };
  else reliability = { category: 'Reliability', rating: 'weak', rules: 1, confidence: 'low', basis: 'CI config exists and no test files were found. Runtime reliability is still not measured.' };

  const performance = map.datastores.length > 0 || has(corpus, /(^|\/)(cache|redis|memcached)[^/]*$/i)
    ? { category: 'Performance', rating: 'adequate' as const, rules: 1, confidence: 'low' as const, basis: 'A cache, datastore, or Redis hint is in the tree. This is not a benchmark.' }
    : unseen('Performance');
  const scalability = has(corpus, /hpa|autoscal|replicas/i)
    ? { category: 'Scalability', rating: 'adequate' as const, rules: 1, confidence: 'low' as const, basis: 'A replica or autoscaler hint is in a filename. Live capacity is not measured.' }
    : unseen('Scalability');
  const integrity = has(corpus, /migration/i)
    ? { category: 'Data integrity', rating: 'adequate' as const, rules: 1, confidence: 'low' as const, basis: 'A migration path is present. Backups and restore drills are not proven.' }
    : unseen('Data integrity');
  let cost: ReturnType<typeof unseen>;
  try {
    await access(path.join(corpus.root, '.archsutra', 'budget.json'));
    cost = { category: 'Cost', rating: 'adequate', rules: 1, confidence: 'low', basis: 'A local budget file exists. Spend and invoices are not read.' };
  } catch {
    cost = unseen('Cost');
  }
  return [reliability, performance, scalability, integrity, cost];
}
