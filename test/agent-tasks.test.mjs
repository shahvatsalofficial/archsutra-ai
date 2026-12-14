// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah

import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { runAudit } from '../dist/audit.js';
import { agentTasks, findingsJson, renderAuditReport } from '../dist/report.js';
import { validateFindings } from '../dist/verify.js';

test('agent_tasks lists goal, constraints, files, and validation for each finding', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'archsutra-agent-'));
  try {
    await mkdir(path.join(dir, 'src'), { recursive: true });
    await writeFile(path.join(dir, 'README.md'), '# agent tasks\n', 'utf8');
    await writeFile(path.join(dir, 'src', 'a.js'), `${['ev', 'al'].join('')}(userInput);\n`, 'utf8');
    const res = await runAudit(dir);
    assert.ok(res.findings.length > 0);
    const tasks = agentTasks(res.findings);
    assert.equal(tasks.length, res.findings.length);
    for (const t of tasks) {
      assert.ok(t.id);
      assert.ok(t.rule);
      assert.ok(t.goal.length > 0);
      assert.ok(Array.isArray(t.constraints) && t.constraints.length > 0);
      assert.ok(Array.isArray(t.files) && t.files.length > 0);
      assert.equal(t.validation, 'archsutra audit . --fail-on high');
    }
    const json = findingsJson(res);
    assert.equal(json.schemaVersion, '1.2.0');
    assert.deepEqual(json.agent_tasks, tasks);
    assert.deepEqual(validateFindings(json), []);
    const md = renderAuditReport(res);
    assert.match(md, /## Agent tasks/);
    assert.match(md, /Validation/);
    assert.match(md, /archsutra audit \. --fail-on high/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
