// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah
// Repository search basics: metadata limits, README shape, preview image, community files, release notes, phrases.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { apply, invalid, report, safeRepo } from '../scripts/apply-repo-metadata.mjs';
import { HEADING, releaseNotes } from '../scripts/release-notes.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => readFileSync(path.join(ROOT, file), 'utf8').replace(/\r\n/g, '\n');
const meta = JSON.parse(read('docs/seo/repo-metadata.json'));
const PREVIEW = 'docs/brand/png/github-social-preview-1280x640.png';

test('the metadata file is inside the limits, and each limit is enforced', () => {
  assert.deepEqual(invalid(meta), []);
  for (const [change, pattern] of [
    [{ about: 'x'.repeat(351) }, /350/],
    [{ about: 'offline tool' }, /main phrase/],
    [{ about: meta.about.replace('offline', 'local') }, /offline/],
    [{ homepage: 'http://example.com' }, /homepage/],
    [{ topics: meta.topics.slice(0, 9) }, /10 to 20/],
    [{ topics: [...meta.topics.slice(0, 10), 'Bad Topic'] }, /valid/],
  ]) assert.match(invalid({ ...meta, ...change }).join(';'), pattern);
});

test('apply writes through gh, and the report never fails on a difference', () => {
  const calls = [];
  apply('o/r', meta, (args) => calls.push(args));
  assert.ok(calls[0].includes(`description=${meta.about}`));
  assert.ok(calls[1].includes('names[]=sarif'));
  assert.throws(() => apply('o/r', { ...meta, topics: [] }, () => assert.fail('wrote invalid metadata')), /topics/);
  const gh = (live) => (args) => JSON.stringify(args[1].endsWith('profile') ? { health_percentage: 87 } : live);
  assert.deepEqual(report('o/r', meta, gh({ description: meta.about, homepage: meta.homepage, topics: meta.topics })), ['about, homepage and topics match', 'community profile score: 87']);
  assert.ok(report('o/r', meta, gh({ topics: [] })).includes('differs: topics'));
  assert.match(report('o/r', meta, () => { throw new Error('offline'); })[0], /^NOT_RUN/);
  assert.equal(safeRepo('o/r'), 'o/r');
  assert.equal(safeRepo('shahvatsalofficial/archsutra-ai'), 'shahvatsalofficial/archsutra-ai');
  assert.equal(safeRepo('../etc/passwd'), null);
  assert.equal(safeRepo('../x'), null);
  assert.equal(safeRepo('o/r;rm'), null);
  assert.throws(() => apply('../x', meta, () => assert.fail('wrote with a bad repo')), /owner\/name/);
  assert.match(report('not a repo', meta, () => assert.fail('read with a bad repo'))[0], /^NOT_RUN/);
  assert.match(read('scripts/apply-repo-metadata.mjs'), /See the job log\. This report never fails the workflow/);
});

/** Reasons the README does not answer a searcher first. */
function readmeProblems(text) {
  const prose = text.replace(/^```[\s\S]*?^```/gm, '');
  const out = [];
  const h1 = [...prose.matchAll(/^# (.+)$/gm)];
  if (h1.length !== 1 || !h1[0]?.[1].toLowerCase().includes(meta.phrase)) out.push('one H1 with the main phrase');
  const first = (prose.slice((h1[0]?.index ?? 0) + (h1[0]?.[0].length ?? 0)).trim().split('\n\n')[0] ?? '').replace(/[*`]/g, '');
  if (first.split(/\s+/).length > 60 || !first.toLowerCase().includes(meta.phrase)) out.push('first paragraph');
  if (!/^npx [^\n]*archsutra-ai@[\d.]+ audit \./m.test(text)) out.push('install command');
  if (!/alt="[^"]+"|!\[[^\]]+\]\(/.test(text)) out.push('image with alt');
  if (!/^## Contents$/m.test(text)) out.push('table of contents');
  if (!/img\.shields\.io|badge\.svg/.test(text)) out.push('badges');
  for (const target of ['guides/comparison.md', 'proof/benchmarks.md']) if (!text.includes(`(docs/${target})`)) out.push(target);
  return out;
}

test('the README answers first', () => {
  assert.deepEqual(readmeProblems(read('README.md')), []);
  assert.equal(readmeProblems('# Other\n\nnothing').length, 8);
});

test('the preview image is 1280 by 640 and is what Pages shares', () => {
  const png = readFileSync(path.join(ROOT, PREVIEW));
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1280, 640]);
  for (const page of ['docs/index.html', 'docs/playground/index.html']) assert.ok(read(page).includes('brand/png/github-social-preview-1280x640.png'), page);
});

test('community files exist', () => {
  for (const file of ['CITATION.cff', 'LICENSE', 'SECURITY.md', 'CONTRIBUTING.md', '.github/ISSUE_TEMPLATE/bug_report.md', '.github/ISSUE_TEMPLATE/feature_request.md']) assert.ok(existsSync(path.join(ROOT, file)), file);
});

test('release notes say what changed for the user', () => {
  const log = `## Unreleased\n\n## 1.1.0 - 2027-01-01\n\n${HEADING}\n\n- faster\n\n### Fixed\n- x\n\n## 1.0.0 - 2026-01-01\n\n- y\n`;
  assert.match(releaseNotes(log, 'v1.1.0'), /faster/);
  assert.throws(() => releaseNotes(log, 'v1.0.0'), /What changed for you/);
  assert.throws(() => releaseNotes(log, 'v2.0.0'), /no section/);
  assert.throws(() => releaseNotes(log, '1.1.0'), /vX\.Y\.Z/);
  // Releases after 0.8.9 and whatever is waiting for the next one.
  const changelog = read('CHANGELOG.md');
  const unreleased = changelog.split(/^## /m).find((s) => s.startsWith('Unreleased'));
  if (/^- /m.test(unreleased)) assert.doesNotThrow(() => releaseNotes(changelog.replace('## Unreleased', '## 999.0.0 - x'), 'v999.0.0'));
  for (const [, v] of changelog.matchAll(/^## (\d+\.\d+\.\d+) /gm)) {
    const [a, b, c] = v.split('.').map(Number);
    if (a > 0 || b > 8 || (b === 8 && c > 9)) assert.doesNotThrow(() => releaseNotes(changelog, `v${v}`));
  }
  assert.match(read('.github/workflows/release.yml'), /release-notes\.mjs "\$TAG"/);
});

test('each planned phrase appears on the pages that claim to answer it', () => {
  const rows = [...read('docs/seo/keywords.md').matchAll(/^\| ([a-z ]+) \| [^|]+ \| ([^|]+) \|$/gm)];
  assert.ok(rows.length >= 4);
  for (const [, phrase, where] of rows) {
    const files = [...where.matchAll(/`([^`]+\.md)`/g)].map((m) => m[1]);
    assert.ok(files.length, phrase);
    for (const file of files) assert.ok(read(`docs/${file}`).toLowerCase().includes(phrase), `${phrase} is not in docs/${file}`);
  }
});
