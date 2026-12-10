// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah

/** Words that mark a pre-release. A version with one sorts before the same version without it. */
const PRE = ['dev', 'alpha', 'a', 'beta', 'b', 'preview', 'pre', 'rc', 'c', 'snapshot'];
/** Words that mark a post-release. They sort after the plain version. */
const POST = ['post', 'p', 'sp', 'patch', 'final', 'ga', 'release'];

function tokens(version: string): string[] {
  const clean = version.trim().toLowerCase().replace(/^v(?=\d)/, '').replace(/\+.*$/, '');
  return clean.match(/\d+|[a-z]+/g) ?? [];
}

const isNum = (t: string): boolean => /^\d+$/.test(t);

function rankWord(word: string): number {
  const pre = PRE.indexOf(word);
  if (pre >= 0) return -100 + pre;
  const post = POST.indexOf(word);
  return post >= 0 ? 100 + post : 50;
}

function restIsZero(rest: string[]): boolean {
  return rest.every((t) => isNum(t) && Number(t) === 0);
}

/**
 * Compare two versions of any ecosystem. Returns a negative number when a is older.
 * One tolerant ordering for semver, PEP 440 style, Maven and calendar versions.
 * It is a close approximation, not each ecosystem's full spec. Callers report "unknown" for a version nobody can parse.
 */
export function compareVersions(a: string, b: string): number {
  const ta = tokens(a);
  const tb = tokens(b);
  const n = Math.max(ta.length, tb.length);
  for (let i = 0; i < n; i++) {
    const x = ta[i];
    const y = tb[i];
    if (x === undefined) {
      if (restIsZero(tb.slice(i))) return 0;
      return isNum(y) ? -1 : rankWord(y) < 0 ? 1 : -1;
    }
    if (y === undefined) {
      if (restIsZero(ta.slice(i))) return 0;
      return isNum(x) ? 1 : rankWord(x) < 0 ? -1 : 1;
    }
    if (isNum(x) && isNum(y)) {
      const d = Number(x) - Number(y);
      if (d !== 0) return d < 0 ? -1 : 1;
    } else if (isNum(x)) {
      return rankWord(y) < 0 ? 1 : -1;
    } else if (isNum(y)) {
      return rankWord(x) < 0 ? -1 : 1;
    } else if (x !== y) {
      return rankWord(x) < rankWord(y) ? -1 : rankWord(x) > rankWord(y) ? 1 : x < y ? -1 : 1;
    }
  }
  return 0;
}

export function isParsable(version: string): boolean {
  return /\d/.test(version) && tokens(version).length > 0;
}

export interface RangeEvent {
  introduced?: string;
  fixed?: string;
  last_affected?: string;
  limit?: string;
}

export interface AffectedRange {
  type: string;
  events: RangeEvent[];
}

function eventVersion(e: RangeEvent): string {
  return e.introduced ?? e.fixed ?? e.last_affected ?? e.limit ?? '';
}

/** OSV range evaluation: walk the sorted events and keep the last state that applies to this version. */
export function inRange(version: string, range: AffectedRange): boolean {
  if (range.type === 'GIT') return false;
  const events = [...range.events].sort((x, y) => {
    const vx = eventVersion(x);
    const vy = eventVersion(y);
    if (vx === '0') return vy === '0' ? 0 : -1;
    if (vy === '0') return 1;
    return compareVersions(vx, vy);
  });
  let affected = false;
  for (const e of events) {
    if (e.introduced !== undefined) {
      if (e.introduced === '0' || compareVersions(version, e.introduced) >= 0) affected = true;
    } else if (e.fixed !== undefined) {
      if (compareVersions(version, e.fixed) >= 0) affected = false;
    } else if (e.last_affected !== undefined) {
      if (compareVersions(version, e.last_affected) > 0) affected = false;
    }
  }
  return affected;
}

/** Lowest fixed version above the installed one, or undefined when no range names one. */
export function minimalFix(version: string, ranges: AffectedRange[]): string | undefined {
  const fixes: string[] = [];
  for (const r of ranges) for (const e of r.events) if (e.fixed && compareVersions(e.fixed, version) > 0) fixes.push(e.fixed);
  fixes.sort(compareVersions);
  return fixes[0];
}
