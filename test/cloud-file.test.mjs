// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isCloudFile } from '../dist/pack-cloud.js';

test('cloud files are recognised by extension, folder or name', () => {
  for (const rel of ['main.tf', 'a/b.BICEP', 'k8s/app.yaml', 'x/Helm/templates/y.yml', 'template.yaml', 'a/stack-prod.json']) assert.equal(isCloudFile(rel), true, rel);
  for (const rel of ['app.yaml', 'k8s.yaml', 'src/template.ts', 'a/my-stack.json', 'deploy/readme.md']) assert.equal(isCloudFile(rel), false, rel);
});
