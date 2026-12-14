// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah

import type { Finding } from './types.js';

/** One repair task an AI agent can take from a finding. Offline. No network. */
export interface AgentTask {
  id: string;
  rule: string;
  goal: string;
  constraints: string[];
  files: string[];
  validation: string;
}

const VALIDATION = 'archsutra audit . --fail-on high';

export function agentTasks(findings: Finding[]): AgentTask[] {
  return findings.map((f) => {
    const files = [...new Set(f.evidence.map((e) => e.path).filter((p) => p && p !== '.'))];
    const constraints = [
      f.acceptanceCriteria,
      ...(f.caveats ? [f.caveats] : []),
      `severity=${f.severity}`,
      `confidence=${f.confidence}`,
      `verify note: ${f.verification}`,
    ].filter((s) => typeof s === 'string' && s.trim().length > 0);
    return {
      id: f.id,
      rule: f.rule,
      goal: f.fix,
      constraints,
      files: files.length ? files : ['.'],
      validation: VALIDATION,
    };
  });
}

export function renderAgentTasks(tasks: AgentTask[]): string {
  if (!tasks.length) {
    return ['## Agent tasks', '', '_No findings, so there are no repair tasks._', ''].join('\n');
  }
  const blocks = tasks.map((t) => [
    `### ${t.id}`,
    '',
    `- **Rule:** ${t.rule}`,
    `- **Goal:** ${t.goal}`,
    `- **Files:** ${t.files.map((p) => `\`${p}\``).join(', ')}`,
    `- **Validation:** \`${t.validation}\``,
    '',
    '**Constraints**',
    ...t.constraints.map((c) => `- ${c}`),
    '',
  ].join('\n'));
  return ['## Agent tasks', '', 'Copy one block into Claude Code, Cursor, or GitHub Copilot. Re-run the validation command after the edit. Nothing is uploaded.', '', ...blocks].join('\n');
}
