// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import Module from 'node:module';
import { test } from 'node:test';
import { parse } from 'yaml';
import { brokenLinks, withoutSamples } from '../scripts/check-links.mjs';
import { newFindings } from '../scripts/image-vulns.mjs';

test('VS Code extension loads and registers its command with a stubbed vscode module', () => {
  const sent = [];
  const commands = {};
  const stub = {
    commands: { registerCommand: (id, fn) => { commands[id] = fn; return { dispose() {} }; } },
    window: { createTerminal: () => ({ sendText: (t) => sent.push(t), show() {} }) },
  };
  const load = Module._load;
  Module._load = (request, ...rest) => (request === 'vscode' ? stub : load.call(Module, request, ...rest));
  try {
    const extension = createRequire(import.meta.url)('../editors/vscode/extension.js');
    const subscriptions = [];
    extension.activate({ subscriptions });
    assert.equal(subscriptions.length, 1);
    const manifest = JSON.parse(readFileSync('editors/vscode/package.json', 'utf8'));
    assert.deepEqual(Object.keys(commands), manifest.contributes.commands.map((c) => c.command));
    commands['archsutra.audit']();
    assert.match(sent[0], /archsutra-ai audit/);
    extension.deactivate();
  } finally {
    Module._load = load;
  }
});

test('link check: the built site resolves, the planted bad page does not', () => {
  assert.deepEqual(brokenLinks('docs'), []);
  const bad = brokenLinks('fixtures/bad-site');
  assert.equal(bad.length, 2, bad.join('\n'));
});

test('sample markup is removed even when a tag is nested inside itself', () => {
  assert.equal(withoutSamples('<p>keep</p><script>href="missing.html"</script>'), '<p>keep</p>');
  assert.doesNotMatch(withoutSamples('<scr<script>ipt>alert(1)</script>'), /<script/i);
  assert.match(withoutSamples('<a href="gone.html">x</a>'), /href="gone.html"/);
});

const match = (id, severity, state) => ({ vulnerability: { id, severity, fix: { state } }, artifact: { name: 'p' } });

test('image scan: only new, fixable, High or above findings count; a broken report is an error', () => {
  const base = { matches: [match('CVE-1', 'High', 'fixed')] };
  const head = { matches: [match('CVE-1', 'High', 'fixed'), match('CVE-2', 'Critical', 'fixed'), match('CVE-3', 'High', 'not-fixed'), match('CVE-4', 'Low', 'fixed')] };
  assert.deepEqual(newFindings(head, base), ['CVE-2 p']);
  assert.deepEqual(newFindings(base, base), []);
  assert.throws(() => newFindings({}));
});

test('base image is pinned by digest and Dependabot watches it', () => {
  assert.match(readFileSync('Dockerfile', 'utf8'), /^FROM \S+:\S+@sha256:[0-9a-f]{64}$/m);
  const config = parse(readFileSync('.github/dependabot.yml', 'utf8'));
  assert.ok(config.updates.some((u) => u['package-ecosystem'] === 'docker'));
});

test('lint covers every first-party JavaScript folder', () => {
  const { includes } = JSON.parse(readFileSync('biome.json', 'utf8')).files;
  for (const folder of ['src/', 'scripts/', 'test/', 'docs/assets/', 'editors/']) {
    assert.ok(includes.some((i) => i.startsWith(folder)), folder);
  }
});

const samplePages = [
  'examples/brownfield-monolith/sample-output/audit-report.html',
  'examples/brownfield-monolith/sample-output/current-state.html',
  'examples/brownfield-monolith/sample-output/index.html',
  'docs/sample-report/audit-report.html',
  'docs/sample-report/current-state.html',
  'docs/sample-report/index.html',
];

/** Scrollable sample regions that axe flags when they cannot take keyboard focus. */
function unreachableScroll(html) {
  return [...html.matchAll(/class="table-wrap">|<pre class="mermaid">/g)].map((m) => m[0]);
}

test('sample report tables and diagrams can take keyboard focus', () => {
  for (const file of samplePages) assert.deepEqual(unreachableScroll(readFileSync(file, 'utf8')), [], file);
  assert.deepEqual(unreachableScroll('<div class="table-wrap"><table></table></div>'), ['class="table-wrap">']);
  assert.deepEqual(unreachableScroll('<pre class="mermaid">flowchart TB</pre>'), ['<pre class="mermaid">']);
  assert.deepEqual(unreachableScroll('<div class="table-wrap" tabindex="0"></div><pre class="mermaid" tabindex="0"></pre>'), []);
});
