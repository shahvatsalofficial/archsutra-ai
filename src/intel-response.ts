// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah

import { readLines } from './fsutil.js';
import type { Corpus } from './types.js';
import { PROVIDER_PATTERNS, scanSecretsV2 } from './pack-secrets-v2.js';

export interface PublishIssue {
  path: string;
  line?: number;
  reason: string;
  revokeUrl?: string;
}

export interface PublishCheckResult {
  ok: boolean;
  checkedFiles: number;
  issues: PublishIssue[];
  checklist: string[];
}

const SENSITIVE_FILE = /(?:^|\/)(?:\.env(?:\.[^/]+)?|id_rsa|id_ed25519|.*\.pem|.*\.key|.*\.p12|.*\.pfx|credentials\.json|service-account.*\.json)$/i;

/** Check files that would be shipped in an npm/PyPI/Docker artifact for secrets or sensitive files. */
export async function runPublishCheck(corpus: Corpus): Promise<PublishCheckResult> {
  const issues: PublishIssue[] = [];
  let checkedFiles = 0;

  for (const f of corpus.files) {
    if (/(^|\/)(?:node_modules|\.git|\.archsutra|test|tests|fixtures)\//.test(f.rel)) continue;
    checkedFiles++;
    if (SENSITIVE_FILE.test(f.rel)) {
      issues.push({ path: f.rel, reason: 'Sensitive key or .env file would be included in a published artifact' });
    }
    const lines = await readLines(f);
    if (!lines) continue;
    for (const hit of scanSecretsV2(f.rel, lines)) {
      issues.push({ path: f.rel, line: hit.line, reason: hit.excerpt, revokeUrl: hit.revokeUrl });
    }
  }

  const checklist = [
    '1. Revoke any exposed provider tokens immediately using the revoke URLs above.',
    '2. Audit provider access logs for unauthorized usage during the exposure window.',
    '3. Rotate dependent credentials and update CI/CD secrets.',
    '4. Add sensitive files to .npmignore, .dockerignore, and .gitignore before publishing.',
  ];
  return { ok: issues.length === 0, checkedFiles, issues, checklist };
}

export function providerRevokeGuide(): { provider: string; patternId: string; revokeUrl: string }[] {
  return PROVIDER_PATTERNS.map((p) => ({ provider: p.provider, patternId: p.id, revokeUrl: p.revokeUrl }));
}
