// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah

import type { Draft } from './rules-extra.js';
import type { Evidence } from './types.js';

export interface ProviderPattern {
  id: string;
  provider: string;
  regex: RegExp;
  revokeUrl: string;
}

export interface SecretAllowRule {
  pattern: string;
  reason: string;
  expiresAt?: string;
}

export interface SecretV2Hit {
  provider: string;
  patternId: string;
  line: number;
  excerpt: string;
  revokeUrl: string;
}

/** High-precision provider token patterns with offline format checks. Never echo raw matches. */
export const PROVIDER_PATTERNS: readonly ProviderPattern[] = [
  { id: 'github-pat', provider: 'GitHub', regex: /\bgh[pousr]_[A-Za-z0-9]{36,255}\b/, revokeUrl: 'https://github.com/settings/tokens' },
  { id: 'github-fine', provider: 'GitHub', regex: /\bgithub_pat_[A-Za-z0-9_]{59,255}\b/, revokeUrl: 'https://github.com/settings/tokens' },
  { id: 'aws-akid', provider: 'AWS', regex: /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/, revokeUrl: 'https://console.aws.amazon.com/iam/home#/security_credentials' },
  { id: 'stripe-live', provider: 'Stripe', regex: /\b(?:sk|rk)_live_[0-9a-zA-Z]{24,99}\b/, revokeUrl: 'https://dashboard.stripe.com/apikeys' },
  { id: 'slack-token', provider: 'Slack', regex: /\bxox[baprs]-[0-9]{10,13}-[0-9]{10,13}-[a-zA-Z0-9]{24,}\b/, revokeUrl: 'https://api.slack.com/apps' },
  { id: 'openai-key', provider: 'OpenAI', regex: /\bsk-(?:proj-)?[A-Za-z0-9_-]{32,}\b/, revokeUrl: 'https://platform.openai.com/api-keys' },
  { id: 'anthropic-key', provider: 'Anthropic', regex: /\bsk-ant-api03-[A-Za-z0-9_-]{40,}\b/, revokeUrl: 'https://console.anthropic.com/settings/keys' },
  { id: 'npm-token', provider: 'npm', regex: /\bnpm_[A-Za-z0-9]{36}\b/, revokeUrl: 'https://www.npmjs.com/settings/tokens' },
  { id: 'pypi-token', provider: 'PyPI', regex: /\bpypi-AgEIcHlwaS5vcmc[A-Za-z0-9_-]{50,}\b/, revokeUrl: 'https://pypi.org/manage/account/token/' },
  { id: 'sendgrid-key', provider: 'SendGrid', regex: /\bSG\.[A-Za-z0-9_-]{22}\.[A-Za-z0-9_-]{43}\b/, revokeUrl: 'https://app.sendgrid.com/settings/api_keys' },
  { id: 'twilio-key', provider: 'Twilio', regex: /\bSK[0-9a-f]{32}\b/, revokeUrl: 'https://console.twilio.com/' },
  { id: 'linear-key', provider: 'Linear', regex: /\blin_api_[A-Za-z0-9]{40}\b/, revokeUrl: 'https://linear.app/settings/api' },
  { id: 'clickup-key', provider: 'ClickUp', regex: /\bpk_[0-9]{5,12}_[A-Z0-9]{32}\b/, revokeUrl: 'https://app.clickup.com/settings/apps' },
  { id: 'gcp-api-key', provider: 'GCP', regex: /\bAIza[0-9A-Za-z_-]{35}\b/, revokeUrl: 'https://console.cloud.google.com/apis/credentials' },
  { id: 'cloudflare-token', provider: 'Cloudflare', regex: /\bCF_[A-Za-z0-9_-]{37,}\b/, revokeUrl: 'https://dash.cloudflare.com/profile/api-tokens' },
];

export function parseAllowlist(text: string): SecretAllowRule[] {
  try {
    const raw = JSON.parse(text) as unknown;
    if (!Array.isArray(raw)) return [];
    return raw.filter((r): r is SecretAllowRule => Boolean(r && typeof r === 'object' && typeof (r as SecretAllowRule).pattern === 'string' && typeof (r as SecretAllowRule).reason === 'string' && (r as SecretAllowRule).reason.trim().length > 0));
  } catch {
    return [];
  }
}

function isAllowed(line: string, allow: readonly SecretAllowRule[], now: Date): boolean {
  for (const r of allow) {
    if (r.expiresAt && Date.parse(r.expiresAt) < now.getTime()) continue;
    if (line.includes(r.pattern)) return true;
  }
  return false;
}

/** Scan text lines or Jupyter notebook (.ipynb) cells for validated provider tokens. */
export function scanSecretsV2(rel: string, lines: string[], allow: readonly SecretAllowRule[] = [], now: Date = new Date()): SecretV2Hit[] {
  const hits: SecretV2Hit[] = [];
  const scanLine = (text: string, lineNo: number): void => {
    if (text.length > 10_000 || isAllowed(text, allow, now)) return;
    for (const p of PROVIDER_PATTERNS) {
      const m = p.regex.exec(text);
      if (m) {
        hits.push({
          provider: p.provider,
          patternId: p.id,
          line: lineNo,
          excerpt: `${p.provider} token (${p.id}) [REDACTED] — revoke at ${p.revokeUrl}`,
          revokeUrl: p.revokeUrl,
        });
      }
    }
  };

  if (rel.endsWith('.ipynb')) {
    try {
      const nb = JSON.parse(lines.join('\n')) as { cells?: { source?: string[] | string }[] };
      (nb.cells ?? []).forEach((cell, idx) => {
        const src = Array.isArray(cell.source) ? cell.source.join('') : typeof cell.source === 'string' ? cell.source : '';
        src.split(/\r?\n/).forEach((l) => scanLine(l, idx + 1));
      });
    } catch {
      // Malformed notebook falls back to line scan
      lines.forEach((l, i) => scanLine(l, i + 1));
    }
    return hits;
  }

  lines.forEach((l, i) => scanLine(l, i + 1));
  return hits;
}

export function secretV2Drafts(evidence: Evidence[]): Draft[] {
  if (!evidence.length) return [];
  return [{
    rule: 'AS-SEC-018',
    title: 'Provider API token detected (v2 pattern)',
    category: 'security',
    severity: 'critical',
    confidence: 'high',
    evidence,
    impact: 'An exposed provider token grants immediate access to external accounts, billing or repositories.',
    whyItMatters: 'Automated scanners harvest leaked provider tokens within minutes of a push.',
    fix: 'Revoke the token at the provider URL shown, issue a replacement in a secret manager, and scrub git history.',
    verification: 'Re-run `archsutra audit` and confirm the token no longer appears; verify old token returns 401.',
    acceptanceCriteria: 'Exposed token is revoked, rotated, and absent from the working tree and history.',
    effort: 'S',
    ownerType: 'security',
    caveats: 'Token values are always redacted. Use `.archsutra/secret-allowlist.json` with a reason for test fixtures.',
    references: ['https://cwe.mitre.org/data/definitions/798.html'],
  }];
}
