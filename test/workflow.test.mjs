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
  assert.match(yml, /actions\/setup-node@949feb2413d6458794dcd2491c4babbbce0c15c1/);
  assert.match(yml, /persist-credentials: false/);
  assert.match(yml, /grep -Eq '\^\[0-9\]\+\\\.\[0-9\]\+\\\.\[0-9\]\+\$'/);
  assert.equal([...yml.matchAll(/uses: (?!actions\/|[\s]*\.\/)/g)].length, 0);
  for (const use of yml.matchAll(/uses: (\S+)/g)) {
    const ref = use[1];
    assert.ok(ref.startsWith('./') || /@[0-9a-f]{40}\b/.test(ref), ref);
  }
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
