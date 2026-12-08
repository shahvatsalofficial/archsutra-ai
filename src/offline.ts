// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah

import dns from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';

const REFUSED = 'archsutra --offline refused a network call. No command opens a socket.';

function refuse(): never {
  throw new Error(REFUSED);
}

let installed = false;

/**
 * Fail a later socket, DNS lookup, or fetch in this process.
 * No current command opens one. There is no intel-sync command, so there is no exception.
 */
export function installOfflineGuard(): void {
  if (installed) return;
  installed = true;
  net.Socket.prototype.connect = refuse as typeof net.Socket.prototype.connect;
  dns.lookup = refuse as unknown as typeof dns.lookup;
  dns.promises.lookup = (async () => refuse()) as typeof dns.promises.lookup;
  http.request = refuse as typeof http.request;
  https.request = refuse as typeof https.request;
  http.get = refuse as typeof http.get;
  https.get = refuse as typeof https.get;
  globalThis.fetch = (() => Promise.reject(new Error(REFUSED))) as typeof fetch;
}

/** Every command. The value is `no` because none of them open a socket. */
export const COMMAND_NETWORK = {
  init: 'no',
  doctor: 'no',
  map: 'no',
  audit: 'no',
  review: 'no',
  design: 'no',
  'threat-model': 'no',
  modernize: 'no',
  cost: 'no',
  drift: 'no',
  compare: 'no',
  baseline: 'no',
  suppressions: 'no',
  verify: 'no',
  export: 'no',
  html: 'no',
  mcp: 'no',
  install: 'no',
  uninstall: 'no',
  hosts: 'no',
  rules: 'no',
  sign: 'no',
  'verify-report': 'no',
  help: 'no',
  version: 'no',
} as const;
