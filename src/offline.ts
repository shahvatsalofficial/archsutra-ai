// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah

import dns from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';

const REFUSED = 'archsutra --offline refused a network call. intel-sync, explain --ollama, and serve open a socket, and --offline refuses it.';

function refuse(): never {
  throw new Error(REFUSED);
}

let installed = false;

/**
 * Fail a later socket, DNS lookup, or fetch in this process.
 * intel-sync, explain --ollama, and serve can open one. --offline refuses every socket. Nothing is exempt.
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

/** Every command. "no" means no socket. "yes" means the command can open one. */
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
  'bug-report': 'no',
  sign: 'no',
  'verify-report': 'no',
  'intel-verify': 'no',
  'intel-status': 'no',
  'intel-sync': 'yes',
  sbom: 'no',
  inventory: 'no',
  licenses: 'no',
  notice: 'no',
  'publish-check': 'no',
  brief: 'no',
  vex: 'no',
  ask: 'no',
  help: 'no',
  version: 'no',
  config: 'no',
  paths: 'no',
  readiness: 'no',
  comment: 'no',
  living: 'no',
  compliance: 'no',
  fix: 'no',
  hotspots: 'no',
  portfolio: 'no',
  'arch-diff': 'no',
  trackers: 'no',
  plugin: 'no',
  serve: 'yes',
  explain: 'yes',
  demo: 'no',
  completions: 'no',
  'skills-eval': 'no',
  study: 'no',
  lsp: 'no',
  'import-rules': 'no',
} as const;
