// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah

import { promises as fs } from 'node:fs';
import path from 'node:path';
import type { Finding } from './types.js';

export interface BriefDigest {
  timestamp: string;
  total: number;
  added: Finding[];
  resolved: Finding[];
  unchanged: number;
}

const keyOf = (f: Finding): string => `${f.rule}|${f.evidence[0]?.path ?? ''}|${f.evidence[0]?.fingerprint ?? f.id}`;

/** Diff current findings against previous findings to produce a "new since last run" digest. */
export function buildBrief(current: readonly Finding[], previous: readonly Finding[], now: Date = new Date()): BriefDigest {
  const prevMap = new Map(previous.map((f) => [keyOf(f), f]));
  const currMap = new Map(current.map((f) => [keyOf(f), f]));
  const added = current.filter((f) => !prevMap.has(keyOf(f)));
  const resolved = previous.filter((f) => !currMap.has(keyOf(f)));
  const unchanged = current.length - added.length;
  return { timestamp: now.toISOString(), total: current.length, added, resolved, unchanged };
}

export function renderBriefMarkdown(d: BriefDigest): string {
  const lines = [
    `# ArchSutra Brief (${d.timestamp})`,
    '',
    `- Total findings: ${d.total}`,
    `- New since last run: ${d.added.length}`,
    `- Resolved since last run: ${d.resolved.length}`,
    `- Unchanged: ${d.unchanged}`,
  ];
  if (d.added.length) {
    lines.push('', '## New findings', ...d.added.map((f) => `- [${f.severity}] ${f.rule}: ${f.title} (${f.evidence[0]?.path ?? '.'})`));
  }
  if (d.resolved.length) {
    lines.push('', '## Resolved findings', ...d.resolved.map((f) => `- [${f.severity}] ${f.rule}: ${f.title}`));
  }
  return `${lines.join('\n')}\n`;
}

/** Append one trend line to .archsutra/history.jsonl and update .archsutra/last-audit.json. */
export async function recordTrend(root: string, current: readonly Finding[], digest: BriefDigest): Promise<void> {
  const dir = path.join(root, '.archsutra');
  await fs.mkdir(dir, { recursive: true });
  const entry = { timestamp: digest.timestamp, total: digest.total, added: digest.added.length, resolved: digest.resolved.length };
  await fs.appendFile(path.join(dir, 'history.jsonl'), `${JSON.stringify(entry)}\n`, 'utf8');
  await fs.writeFile(path.join(dir, 'last-audit.json'), `${JSON.stringify({ findings: current }, null, 2)}\n`, 'utf8');
}
