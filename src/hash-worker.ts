// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah

import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { parentPort, workerData } from 'node:worker_threads';

const data = workerData as { path?: string } | undefined;
const file = data?.path;
if (!file || file.includes('\0')) throw new Error('hash worker needs a path');
const digest = createHash('sha256').update(readFileSync(file)).digest('hex');
parentPort?.postMessage(digest);
