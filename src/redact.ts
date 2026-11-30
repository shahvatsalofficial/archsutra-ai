const PATTERNS: { name: string; re: RegExp }[] = [
  { name: 'aws-access-key', re: /\bAKIA[0-9A-Z]{16}\b/g },
  { name: 'github-token', re: /\bgh[pousr]_[A-Za-z0-9]{20,}\b/g },
  { name: 'github-pat', re: /\bgithub_pat_[A-Za-z0-9_]{20,}\b/g },
  { name: 'openai-style-key', re: /\bsk-[A-Za-z0-9_-]{20,}\b/g },
  { name: 'slack-token', re: /\bxox[abprs]-[A-Za-z0-9-]{10,}\b/g },
  { name: 'google-api-key', re: /\bAIza[0-9A-Za-z_-]{35}\b/g },
  { name: 'stripe-secret-key', re: /\b[sr]k_live_[A-Za-z0-9]{16,}\b/g },
  { name: 'sendgrid-key', re: /\bSG\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}/g },
  { name: 'npm-token', re: /\bnpm_[A-Za-z0-9]{36}\b/g },
  { name: 'gitlab-token', re: /\bglpat-[A-Za-z0-9_-]{20,}/g },
  { name: 'azure-storage-key', re: /\bAccountKey=[A-Za-z0-9+/]{40,}={0,2}/g },
  { name: 'slack-webhook', re: /https:\/\/hooks\.slack\.com\/services\/T[A-Z0-9]+\/B[A-Z0-9]+\/[A-Za-z0-9]{16,}/g },
  { name: 'twilio-key', re: /\bSK[0-9a-f]{32}\b/g },
  { name: 'huggingface-token', re: /\bhf_[A-Za-z0-9]{30,}\b/g },
  { name: 'jwt', re: /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g },
  { name: 'private-key', re: /-----BEGIN (?:(?:RSA|EC|DSA|OPENSSH|PGP|ENCRYPTED) )?PRIVATE KEY(?: BLOCK)?-----/g },
  { name: 'connection-string', re: /\b((?:postgres(?:ql)?|mysql|mariadb|mongodb(?:\+srv)?|rediss?|amqps?):\/\/[^\s:@/"'`]*:)([^\s@/"'`]+)(@)/gi },
  {
    name: 'credential-assignment',
    re: /\b(password|passwd|secret|api[_-]?key|token|access[_-]?key)\b(\s*[:=]\s*)(["'])([^"'\s]{8,})\3/gi,
  },
];

import { plausibleSecretValue } from './heuristics.js';

export interface SecretHit {
  kind: string;
}

const PLACEHOLDER = /example|placeholder|changeme|your[_-]|x{6,}|(.)\1{9,}/i;

/** Return the kinds of secret found in a line (never the value). */
export function detectSecrets(line: string): SecretHit[] {
  const hits: SecretHit[] = [];
  for (const p of PATTERNS) {
    p.re.lastIndex = 0;
    if (p.name === 'credential-assignment') {
      for (const m of line.matchAll(p.re)) if (plausibleSecretValue(m[4]) && !PLACEHOLDER.test(m[4])) hits.push({ kind: p.name });
    } else if (p.name === 'connection-string') {
      for (const m of line.matchAll(p.re)) if (plausibleSecretValue(m[2]) && !PLACEHOLDER.test(m[2])) hits.push({ kind: p.name });
    } else {
      // Judge the matched value, never the whole line: the word "example" nearby must not hide a key.
      for (const m of line.matchAll(p.re)) if (p.name === 'private-key' || !PLACEHOLDER.test(m[0])) hits.push({ kind: p.name });
    }
  }
  return hits;
}

/** Mask anything that looks like a secret. Used on every excerpt before it reaches a report. */
export function redact(text: string): string {
  let out = text;
  for (const p of PATTERNS) {
    p.re.lastIndex = 0;
    if (p.name === 'credential-assignment') {
      out = out.replace(p.re, (_m, k: string, sep: string, q: string, _v: string) => `${k}${sep}${q}[REDACTED]${q}`);
    } else if (p.name === 'connection-string') {
      out = out.replace(p.re, '$1[REDACTED]$3');
    } else {
      out = out.replace(p.re, `[REDACTED:${p.name}]`);
    }
  }
  return out;
}

export function excerpt(line: string, max = 160): string {
  const r = redact(line.trim());
  return r.length > max ? `${r.slice(0, max)}...` : r;
}
