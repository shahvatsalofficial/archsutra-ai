#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah
//
// docs/proof/benchmarks.md is written from committed JSON only. No number on that page is typed by hand.
//   node scripts/build-benchmarks.mjs            write the page and docs/proof/eval-results.json
//   node scripts/build-benchmarks.mjs --stale    print why the speed table is behind package.json, if it is

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const json = (file) => (existsSync(path.join(ROOT, file)) ? JSON.parse(readFileSync(path.join(ROOT, file), 'utf8')) : null);

export const inputs = (evaluation) => ({
  version: json('package.json').version,
  floor: json('docs/proof/scorecard-floor.json'),
  speed: json('docs/proof/benchmarks.json'),
  batches: ['', '-holdout', '-holdout2'].map((s) => json(`docs/proof/realworld/summary${s}.json`)),
  retention: json('docs/proof/realworld/labeled-recall.json'),
  floors: json('docs/proof/accuracy-floors.json'),
  evaluation,
});

const percent = (n) => (typeof n === 'number' ? `${Math.round(n * 100)}%` : 'NOT_MEASURED');
const range = (ci) => (ci ? `${percent(ci[0])} to ${percent(ci[1])}` : 'NOT_MEASURED');
const day = (iso) => (iso ? String(iso).slice(0, 10) : 'NOT_MEASURED');

/** 95% Wilson interval for k successes in n trials. */
export function wilson(k, n, z = 1.96) {
  if (!n) return null;
  const p = k / n;
  const half = (z * Math.sqrt((p * (1 - p)) / n + (z * z) / (4 * n * n))) / (1 + (z * z) / n);
  const mid = (p + (z * z) / (2 * n)) / (1 + (z * z) / n);
  return [Math.max(0, mid - half), Math.min(1, mid + half)];
}

export function page({ version, floor, speed, batches, retention, floors, evaluation }) {
  const t = evaluation?.totals;
  const planted = t ? t.truePositives + t.falseNegatives : 0;
  const reported = t ? t.truePositives + t.falsePositives : 0;
  return [
    '# Benchmarks',
    '',
    '<!-- summary: Speed, memory, precision and fixture recall, written from committed data files with sample sizes and limits. -->',
    '',
    `Written by \`scripts/build-benchmarks.mjs\` from the data files in this folder. Current package: \`archsutra-ai@${version}\`.`,
    '',
    '## Speed and memory on synthetic repositories',
    '',
    ...(speed
      ? [
          `Measured on \`archsutra-ai@${speed.version}\` on ${day(speed.generatedAt)}: ${speed.env.os}, ${speed.env.cpus} CPU, ${speed.env.ramGB} GB RAM, Node ${speed.env.node}. Report only: no pull request fails on speed.`,
          '',
          '| Case | Files generated | Files scanned | Truncated | Time (ms) | Peak memory (MB) |',
          '|---|---|---|---|---|---|',
          ...speed.rows.map((r) => `| ${r.label} | ${r.files} | ${r.filesScanned} | ${r.truncated ? 'yes' : 'no'} | ${r.ms} | ${r.maxRssMB} |`),
        ]
      : ['NOT_MEASURED']),
    '',
    '## Precision on real repositories',
    '',
    'A finding is valid when it is a real instance of its rule, and actionable when it is worth acting on.',
    '',
    '| Batch | Date | Repositories | Labeled findings | Precision | 95% interval | Actionable | 95% interval |',
    '|---|---|---|---|---|---|---|---|',
    ...batches.filter(Boolean).map((b) => `| ${b.batch} | ${day(b.generatedAt)} | ${b.repos} | ${b.overall.labeled} | ${percent(b.overall.precision)} | ${range(b.overall.ci95)} | ${percent(b.actionable.rate)} | ${range(b.actionable.ci95)} |`),
    '',
    'The first batch drove the fixes, so later batches, on repositories not used for tuning, are the better guide. One person labeled every finding. Method and per-rule numbers are in the [real-world evaluation](../handbook/14-real-world-evaluation.md).',
    '',
    '## Labeled findings still reported',
    '',
    retention
      ? `Of ${retention.labeledValid.total} findings labeled valid, ${retention.labeledValid.stillReported} were still reported (${percent(retention.labeledValid.retention)}), measured on ${day(retention.generatedAt)}.`
      : 'NOT_MEASURED',
    '',
    '## Fixture recall',
    '',
    'This is recall on committed fixtures with planted issues. It is **not** real-world recall.',
    '',
    '| Measure | Result | Sample | 95% interval | Floor that blocks a pull request |',
    '|---|---|---|---|---|',
    `| Recall | ${percent(t?.recall)} | ${planted} planted issues | ${range(wilson(t?.truePositives ?? 0, planted))} | ${percent(floors?.fixtureRecall)} |`,
    `| Precision | ${percent(t?.precision)} | ${reported} reported | ${range(wilson(t?.truePositives ?? 0, reported))} | ${percent(floors?.fixturePrecision)} |`,
    '',
    '## Not measured',
    '',
    '- Recall on real code: NOT_MEASURED.',
    '- Speed on real repositories for the current version: NOT_MEASURED.',
    '- macOS: NOT_MEASURED.',
    '- Precision of rules added after the real-repository study: NOT_MEASURED.',
    '',
    '## Limits',
    '',
    `Synthetic files are uniform, so real repositories differ. A scan stops at fixed file, size and time limits and says when it did. Samples are small. The committed Scorecard floor is ${floor?.minScore ?? 'NOT_MEASURED'}.`,
    '',
  ].join('\n');
}

export function stale({ version, speed }) {
  if (!speed) return 'The speed table has no data.';
  return speed.version === version ? '' : `The speed table was measured on ${speed.version}; the package is ${version}.`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.includes('--stale')) {
    const why = stale(inputs(null));
    if (why) console.log(why);
  } else {
    const { evaluate } = await import('./eval.mjs');
    const evaluation = await evaluate();
    writeFileSync(path.join(ROOT, 'docs', 'proof', 'eval-results.json'), `${JSON.stringify(evaluation, null, 2)}\n`);
    writeFileSync(path.join(ROOT, 'docs', 'proof', 'benchmarks.md'), page(inputs(evaluation)));
    console.log('docs/proof/benchmarks.md written');
  }
}
