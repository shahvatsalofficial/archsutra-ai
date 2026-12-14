// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah

import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { Worker } from 'node:worker_threads';

async function hashOne(file: string): Promise<string> {
  const buf = await readFile(file);
  return createHash('sha256').update(buf).digest('hex');
}

function workerHash(file: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./hash-worker.js', import.meta.url), { workerData: { path: file } });
    const timer = setTimeout(() => {
      worker.terminate().catch(() => undefined);
      reject(new Error('hash worker timed out'));
    }, 10_000);
    worker.once('message', (msg: unknown) => {
      clearTimeout(timer);
      worker.terminate().catch(() => undefined);
      if (typeof msg === 'string' && /^[0-9a-f]{64}$/.test(msg)) resolve(msg);
      else reject(new Error('hash worker returned a bad digest'));
    });
    worker.once('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

/** Four or more files use worker threads. Fewer files, or a worker failure, stay on the main thread. */
export async function hashFiles(absPaths: string[]): Promise<string[]> {
  if (absPaths.length < 4) return Promise.all(absPaths.map((file) => hashOne(file)));
  try {
    return await Promise.all(absPaths.map((file) => workerHash(file)));
  } catch {
    return Promise.all(absPaths.map((file) => hashOne(file)));
  }
}
