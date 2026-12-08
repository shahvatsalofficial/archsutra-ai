import { plausibleSecretValue } from './heuristics.js';
import { PROVIDER_PATTERNS } from './secret-patterns.js';
import { stripUnsafe } from './text.js';

const PATTERNS: { name: string; re: RegExp }[] = [
  ...PROVIDER_PATTERNS,
  { name: 'private-key', re: /-----BEGIN (?:(?:RSA|EC|DSA|OPENSSH|PGP|ENCRYPTED) )?PRIVATE KEY(?: BLOCK)?-----/g },
  { name: 'connection-string', re: /\b((?:postgres(?:ql)?|mysql|mariadb|mongodb(?:\+srv)?|rediss?|amqps?):\/\/[^\s:@/"'`]*:)([^\s@/"'`]+)(@)/gi },
  {
    name: 'credential-assignment',
    re: /\b(password|passwd|secret|api[_-]?key|token|access[_-]?key)\b(\s*[:=]\s*)(["'])([^"'\s]{8,})\3/gi,
  },
];

export function secretPatternSources(): { id: string; source: string; flags: string }[] {
  return [
    ...PATTERNS.map((pattern) => ({ id: pattern.name, source: pattern.re.source, flags: pattern.re.flags })),
    { id: 'any-other', source: ANY_OTHER.source, flags: ANY_OTHER.flags },
  ];
}

export interface SecretHit {
  kind: string;
}

const PLACEHOLDER = /example|placeholder|changeme|your[_-]|x{6,}|(.)\1{9,}/i;

/** One pass over all prefix patterns: most lines match none, and running 60 patterns on each is slow. */
const ASSIGNMENT = PATTERNS.filter((p) => p.name === 'credential-assignment');
const ANY_OTHER = new RegExp(PATTERNS.filter((p) => !ASSIGNMENT.includes(p)).map((p) => `(?:${p.re.source})`).join('|'), 'i');

/** Return the kinds of secret found in a line (never the value). */
export function detectSecrets(line: string): SecretHit[] {
  const hits: SecretHit[] = [];
  for (const p of ANY_OTHER.test(line) ? PATTERNS : ASSIGNMENT) {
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
  const r = stripUnsafe(redact(line.trim()).replace(/\t/g, ' '));
  return r.length > max ? `${r.slice(0, max)}...` : r;
}

/** A `BEGIN ... PRIVATE KEY` header counts only with key material after it; code and docs often just name it. */
export function looksLikeRealKey(lines: string[], i: number): boolean {
  const next = (lines[i + 1] ?? '').trim();
  return /^[A-Za-z0-9+/=]{40,}$/.test(next) || /^Proc-Type:/.test(next) || /PRIVATE KEY-----(?:\\n|\s)*[A-Za-z0-9+/=]{40,}/.test(lines[i]);
}
