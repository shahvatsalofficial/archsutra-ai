// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah

import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { UsageError } from './write.js';

const run = promisify(execFile);
const REF = /^[A-Za-z0-9_./@~^-]{1,80}$/;

export async function changedFiles(root: string, ref: string): Promise<Set<string>> {
  if (!REF.test(ref) || ref.includes('..')) throw new UsageError('AS-E003: --changed-since ref is not a safe git ref.');
  try {
    const out = await run('git', ['-C', root, 'diff', '--name-only', ref, '--'], { timeout: 10_000, windowsHide: true });
    return new Set(out.stdout.split(/\r?\n/).filter(Boolean).map((file) => file.replace(/\\/g, '/')));
  } catch {
    throw new UsageError(`AS-E003: git diff failed for "${ref}".`);
  }
}

export function filterFindings<T extends { evidence: { path: string }[] }>(findings: T[], files: Set<string>): T[] {
  return findings.filter((finding) => finding.evidence.some((item) => files.has(item.path)));
}
