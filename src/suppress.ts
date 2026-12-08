import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { Finding } from './types.js';

import { compileGlob } from './fsutil.js';
import { UsageError } from './write.js';

export interface Suppression {
  rule?: string;
  /** A file, a folder or a glob. */
  path?: string;
  /** One location, as printed in findings.json. */
  fingerprint?: string;
  owner?: string;
  reason: string;
  expires?: string;
}

/** All valid entries, expired ones included. A missing file means none; invalid JSON throws. An entry needs a reason and a rule or fingerprint. */
export async function readSuppressions(root: string): Promise<Suppression[]> {
  const abs = path.join(root, '.archsutra', 'suppress.json');
  let text: string;
  try {
    text = await readFile(abs, 'utf8');
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw e;
  }
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new UsageError('.archsutra/suppress.json is not valid JSON. Fix it or delete it; nothing was changed.');
  }
  const list = Array.isArray(raw) ? raw : (raw as { suppress?: unknown }).suppress;
  if (!Array.isArray(list)) throw new UsageError('.archsutra/suppress.json must be an array, or an object with a suppress array.');
  const text1 = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
  const out: Suppression[] = [];
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const row = item as Record<string, unknown>;
    const rule = text1(row.rule);
    const fingerprint = text1(row.fingerprint);
    const reason = text1(row.reason);
    if (!reason || (!rule && !fingerprint)) continue;
    out.push({ rule, fingerprint, reason, owner: text1(row.owner), expires: text1(row.expires), path: text1(row.path)?.replace(/\\/g, '/').replace(/^\.\//, '') });
  }
  return out;
}

export const isExpired = (s: Suppression, today = new Date().toISOString().slice(0, 10)): boolean => Boolean(s.expires && s.expires < today);

export async function loadSuppressions(root: string, today?: string): Promise<Suppression[]> {
  return (await readSuppressions(root)).filter((s) => !isExpired(s, today));
}

/**
 * Split findings into what stays visible and what is suppressed, location by location: a suppression
 * never hides other locations of the same rule.
 */
export function applySuppressions<T extends Pick<Finding, 'rule' | 'evidence'>>(findings: T[], rules: Suppression[]): { visible: T[]; hidden: (T & { reason: string })[] } {
  const visible: T[] = [];
  const hidden: (T & { reason: string })[] = [];
  for (const f of findings) {
    const mine = rules.filter((s) => !s.rule || s.rule === f.rule).map((s) => ({ ...s, glob: s.path ? compileGlob(s.path.includes('/') ? s.path : `./${s.path}`) : undefined }));
    const reasonFor = (e: Finding['evidence'][number]): string | undefined =>
      mine.find((s) => (s.fingerprint ? s.fingerprint === e.fingerprint : !s.path || e.path === s.path || e.path.startsWith(`${s.path}/`) || (/[*?]/.test(s.path) && s.glob!.test(e.path))))?.reason;
    const keep = f.evidence.filter((e) => !reasonFor(e));
    const gone = f.evidence.filter((e) => reasonFor(e));
    if (keep.length) visible.push({ ...f, evidence: keep });
    if (gone.length) hidden.push({ ...f, evidence: gone, reason: [...new Set(gone.map((e) => reasonFor(e)!))].join('; ') });
  }
  return { visible, hidden };
}
