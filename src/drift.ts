import { createHash } from 'node:crypto';
import { mdCode } from './text.js';
import type { Evidence, Finding, Severity } from './types.js';

/**
 * One identity per location: rule, path and code text, plus a counter for identical lines.
 * Line numbers are left out so moving code does not create a "new" problem.
 */
export function fingerprints(rule: string, evidence: Evidence[]): string[] {
  const seen = new Map<string, number>();
  return evidence.map((e) => {
    let text = (e.excerpt ?? '').replace(/\s+/g, ' ').trim();
    if (rule === 'AS-ARC-003') text = ''; // the excerpt is a line count that changes on every edit
    const base = `${rule}\n${e.path}\n${text}`;
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    return createHash('sha256').update(`${base}\n${n}`).digest('hex').slice(0, 32);
  });
}

export interface DriftRow {
  key: string;
  rule: string;
  path: string;
  before?: Severity;
  after?: Severity;
}

export interface DriftReport {
  added: DriftRow[];
  removed: DriftRow[];
  changed: DriftRow[];
}

function index(list: Finding[]): Map<string, { sev: Severity; path: string; rule: string }> {
  const rows = new Map<string, { sev: Severity; path: string; rule: string }>();
  for (const f of list) {
    const evidence: Evidence[] = f.evidence.length ? f.evidence : [{ path: '.', kind: 'observed' }];
    // Schema 1.0.0 files carry no fingerprint; it is computed the same way for them.
    const computed = fingerprints(f.rule, evidence);
    evidence.map((e, i) => e.fingerprint ?? computed[i]).forEach((print, i) => rows.set(`${f.rule}@${evidence[i].path}#${print}`, { sev: f.severity, path: evidence[i].path, rule: f.rule }));
  }
  return rows;
}

/** Diff two findings lists. Identity is one location of one rule, not the generated sequence id. */
export function diffFindings(before: Finding[], after: Finding[]): DriftReport {
  const prev = index(before);
  const next = index(after);
  const added: DriftRow[] = [];
  const removed: DriftRow[] = [];
  const changed: DriftRow[] = [];
  for (const [key, row] of next) {
    const old = prev.get(key);
    if (!old) added.push({ key, rule: row.rule, path: row.path, after: row.sev });
    else if (old.sev !== row.sev) changed.push({ key, rule: row.rule, path: row.path, before: old.sev, after: row.sev });
  }
  for (const [key, row] of prev) {
    if (!next.has(key)) removed.push({ key, rule: row.rule, path: row.path, before: row.sev });
  }
  const byKey = (a: DriftRow, b: DriftRow) => a.key.localeCompare(b.key);
  added.sort(byKey);
  removed.sort(byKey);
  changed.sort(byKey);
  return { added, removed, changed };
}

export function renderDrift(report: DriftReport, title: string): string {
  const line = (r: DriftRow) => `- ${r.rule} ${mdCode(r.path)}${r.before ? ` ${r.before}` : ''}${r.before && r.after ? ' ->' : ''} ${r.after ?? ''}`.replace(/\s+/g, ' ').trim();
  return [
    `# ${title}`,
    '',
    'Deterministic diff of two ArchSutra findings files. This is not a Semgrep comparison and not a model review.',
    '',
    `Added: ${report.added.length}. Removed: ${report.removed.length}. Severity changed: ${report.changed.length}.`,
    '',
    '## Added',
    report.added.length ? report.added.map(line).join('\n') : '_None._',
    '',
    '## Removed',
    report.removed.length ? report.removed.map(line).join('\n') : '_None._',
    '',
    '## Severity changed',
    report.changed.length ? report.changed.map(line).join('\n') : '_None._',
    '',
  ].join('\n');
}
