// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah

import { createServer, type Server } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { UsageError } from './write.js';

const ALLOWED = new Set(['.html', '.json', '.md', '.txt', '.css', '.svg']);

function safeFile(root: string, urlPath: string): string | undefined {
  if (urlPath.length > 2048 || urlPath.includes('\0') || urlPath.includes('\\')) return undefined;
  let rel = urlPath;
  try {
    rel = decodeURIComponent(urlPath);
  } catch {
    return undefined;
  }
  if (rel === '/') rel = '/index.html';
  if (rel.includes('\0') || !ALLOWED.has(path.posix.extname(rel).toLowerCase())) return undefined;
  const abs = path.resolve(root, `.${rel.split('/').join(path.sep)}`);
  const rootAbs = path.resolve(root);
  if (abs !== rootAbs && !abs.startsWith(rootAbs + path.sep)) return undefined;
  return abs;
}

/** Read-only files from one directory. Binds 127.0.0.1 only. No telemetry. */
export function listenDashboard(root: string, port: number): Promise<{ server: Server; port: number }> {
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new UsageError('AS-E003: --port must be an integer from 0 to 65535.');
  const server = createServer((req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' });
      res.end('method not allowed');
      return;
    }
    const file = safeFile(root, (req.url ?? '/').split('?')[0] ?? '/');
    if (!file) {
      res.writeHead(400, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('bad path');
      return;
    }
    readFile(file)
      .then((buf) => {
        res.writeHead(200, {
          'content-type': 'text/plain; charset=utf-8',
          'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'",
          'x-content-type-options': 'nosniff',
          'cache-control': 'no-store',
        });
        res.end(req.method === 'HEAD' ? undefined : buf);
      })
      .catch(() => {
        res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
        res.end('not found');
      });
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, port: typeof addr === 'object' && addr ? addr.port : port });
    });
  });
}
