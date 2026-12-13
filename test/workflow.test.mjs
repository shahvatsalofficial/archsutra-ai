import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(path.join(root, rel), 'utf8');

test('reusable audit workflow is pinned, read-only, and rejects a bad version', () => {
  const yml = read('.github/workflows/archsutra-reusable.yml');
  assert.match(yml, /workflow_call:/);
  assert.match(yml, /permissions:\s*\n\s*contents: read/);
  assert.match(yml, /actions\/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1/);
  assert.match(yml, /actions\/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce/);
  assert.match(yml, /persist-credentials: false/);
  assert.match(yml, /grep -Eq '\^\[0-9\]\+\\\.\[0-9\]\+\\\.\[0-9\]\+\$'/);
  assert.equal([...yml.matchAll(/uses: (?!actions\/|[\s]*\.\/)/g)].length, 0);
  for (const use of yml.matchAll(/uses: (\S+)/g)) {
    const ref = use[1];
    assert.ok(ref.startsWith('./') || /@[0-9a-f]{40}\b/.test(ref), ref);
  }
});

test('Scorecard publishes results and fails below the committed floor', () => {
  const yml = read('.github/workflows/scorecard.yml');
  assert.match(yml, /ossf\/scorecard-action@23f22cd43608bae7a1f1fa2603d7314dee9538a5/);
  assert.match(yml, /publish_results: true/);
  assert.match(yml, /results_format: json/);
  assert.match(yml, /node scripts\/scorecard-floor\.mjs results\.json/);
  const floor = JSON.parse(read('docs/proof/scorecard-floor.json'));
  assert.equal(floor.minScore, 7.2);
  assert.equal(floor.checks['Pinned-Dependencies'], 9);
});

test('weekly audit calls the reusable workflow and updates one issue', () => {
  const weekly = read('.github/workflows/weekly-audit.yml');
  const example = read('examples/weekly-audit.yml');
  assert.equal(weekly, example);
  assert.match(weekly, /cron: "0 6 \* \* 1"/);
  assert.match(weekly, /uses: \.\/\.github\/workflows\/archsutra-reusable\.yml/);
  assert.match(weekly, /issues: write/);
  assert.match(weekly, /ArchSutra weekly audit/);
  assert.doesNotMatch(weekly, /uses: actions\//);
});
