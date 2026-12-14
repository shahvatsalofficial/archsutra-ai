// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah

import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { hashFiles } from './hash-pool.js';
import type { AuditResult, Corpus } from './types.js';

let cacheNote: string | undefined;

export function takeCacheNote(): string | undefined {
  const note = cacheNote;
  cacheNote = undefined;
  return note;
}

function note(value: string): void {
  cacheNote = value;
}

interface CacheFile {
  key: string;
  hashes: string[];
  result: AuditResult;
}

function cachePath(root: string): string {
  return path.join(root, '.archsutra', 'scan-cache.json');
}

async function toolVersion(): Promise<string> {
  try {
    const raw = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8')) as { version?: string };
    return raw.version ?? '0';
  } catch {
    return '0';
  }
}

function validResult(value: unknown): value is AuditResult {
  if (!value || typeof value !== 'object') return false;
  const row = value as AuditResult;
  return Array.isArray(row.findings) && Array.isArray(row.scorecard) && Array.isArray(row.failedChecks) && Boolean(row.map);
}

/** Return a previous result when every scanned file hash and the tool version still match. */
export async function readScanCache(root: string, corpus: Corpus): Promise<AuditResult | undefined> {
  const file = cachePath(root);
  let text: string;
  try {
    text = await readFile(file, 'utf8');
  } catch {
    return undefined;
  }
  if (text.length > 5_000_000) return undefined;
  let parsed: CacheFile;
  try {
    parsed = JSON.parse(text) as CacheFile;
  } catch {
    return undefined;
  }
  const key = await toolVersion();
  if (parsed.key !== key || !Array.isArray(parsed.hashes) || parsed.hashes.length !== corpus.files.length) return undefined;
  const hashes = await hashFiles(corpus.files.map((item) => item.abs));
  if (hashes.some((hash, i) => hash !== parsed.hashes[i])) return undefined;
  if (!validResult(parsed.result)) return undefined;
  note('hit');
  return parsed.result;
}

export async function writeScanCache(root: string, corpus: Corpus, result: AuditResult): Promise<void> {
  const hashes = await hashFiles(corpus.files.map((item) => item.abs));
  const body: CacheFile = { key: await toolVersion(), hashes, result };
  const file = cachePath(root);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, `${JSON.stringify(body)}\n`, 'utf8');
  if (!cacheNote) note('miss');
}
