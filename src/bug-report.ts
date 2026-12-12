// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah

import { createHash } from 'node:crypto';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { packageRoot } from './adapters.js';

export interface BugReportOpts {
  /** Directory that will hold the bundle. Must be empty or creatable. */
  outDir: string;
  /** CLI argv after node/bin (flags only; paths are basenamed). */
  argv: string[];
  /** Optional error message already sanitised by the caller. */
  errorMessage?: string;
  now?: Date;
}

function basenameOnly(value: string): string {
  if (!value) return value;
  if (value.startsWith('--')) {
    const eq = value.indexOf('=');
    if (eq > 0 && !value.slice(eq + 1).startsWith('-')) {
      return `${value.slice(0, eq + 1)}${path.basename(value.slice(eq + 1))}`;
    }
    return value;
  }
  if (/^[A-Za-z]:[\\/]/.test(value) || value.startsWith('/') || value.includes('\\') || value.includes('/')) {
    return path.basename(value);
  }
  return value;
}

/** Strip absolute paths and common secret-shaped tokens from a single line. */
export function redactLine(line: string): string {
  let out = line
    .replace(/\b[A-Za-z]:\\[^\s"']+/g, '[path]')
    .replace(/(?:\/(?:Users|home|tmp|var|etc)\/[^\s"']+)/g, '[path]')
    .replace(/\b(?:gh[pousr]_|github_pat_|sk-|sk-ant-|AKIA|ASIA|npm_|xox[baprs]-)[A-Za-z0-9_\-]{8,}\b/g, '[redacted]');
  if (out.length > 500) out = `${out.slice(0, 500)}…`;
  return out;
}

export async function buildBugReport(opts: BugReportOpts): Promise<{ files: string[]; summary: string }> {
  const pkg = JSON.parse(await fs.readFile(path.join(packageRoot(), 'package.json'), 'utf8')) as { version: string; name: string };
  const now = opts.now ?? new Date();
  const safeArgv = opts.argv.map(basenameOnly).map(redactLine);
  const payload = {
    tool: pkg.name,
    version: pkg.version,
    generatedAt: now.toISOString(),
    node: process.version,
    platform: `${os.platform()} ${os.release()} ${os.arch()}`,
    argv: safeArgv,
    error: opts.errorMessage ? redactLine(opts.errorMessage) : null,
    note: 'Inspect this folder before attaching it anywhere. Absolute paths and secret-shaped tokens are redacted.',
  };
  const text = `${JSON.stringify(payload, null, 2)}\n`;
  const digest = createHash('sha256').update(text).digest('hex');
  await fs.mkdir(opts.outDir, { recursive: true });
  const reportPath = path.join(opts.outDir, 'bug-report.json');
  const readmePath = path.join(opts.outDir, 'README.txt');
  await fs.writeFile(reportPath, text, 'utf8');
  await fs.writeFile(
    readmePath,
    [
      'ArchSutra AI local bug-report bundle',
      '',
      'This folder is for you to read before you send it to anyone.',
      'It does not upload itself. Absolute paths and secret-shaped tokens are redacted.',
      `SHA-256 of bug-report.json: ${digest}`,
      '',
      'Attach bug-report.json (or the whole folder) only after you have checked it.',
      '',
    ].join('\n'),
    'utf8',
  );
  return {
    files: ['bug-report.json', 'README.txt'],
    summary: `Wrote local bug-report bundle to ${opts.outDir}\nSHA-256(bug-report.json)=${digest}\nInspect before attaching.`,
  };
}
