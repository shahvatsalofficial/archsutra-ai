// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah

import type { Draft } from './rules-extra.js';
import type { Evidence } from './types.js';
import type { Pkg } from './intel-lockfiles.js';

export type LicenceClass = 'permissive' | 'weak-copyleft' | 'strong-copyleft' | 'network-copyleft' | 'source-available' | 'public-domain' | 'unknown';

const PERMISSIVE = /^(?:MIT(?:-0)?|ISC|BSD-[234]-Clause(?:-Clear)?|0BSD|Apache-2\.0|Apache-1\.1|Zlib|BlueOak-1\.0\.0|PSF-2\.0|Python-2\.0|X11|Artistic-2\.0|BSL-1\.0|WTFPL|CC-BY-[34]\.0|NCSA|UPL-1\.0|Libpng|MS-PL|OFL-1\.1)$/i;
const PUBLIC = /^(?:Unlicense|CC0-1\.0|Public-Domain)$/i;
const WEAK = /^(?:LGPL-[123]\.[01](?:-only|-or-later)?|MPL-[12]\.[01]|EPL-[12]\.0|CDDL-1\.[01]|CPL-1\.0|MS-RL|EUPL-1\.[12]|OSL-3\.0)$/i;
const STRONG = /^(?:GPL-[123]\.0(?:-only|-or-later)?|GPL-[123]\.0\+?)$/i;
const NETWORK = /^(?:AGPL-[13]\.0(?:-only|-or-later)?|SSPL-1\.0|CPAL-1\.0)$/i;
const SOURCE_AVAILABLE = /^(?:BUSL-1\.1|Elastic-2\.0|Commons-Clause|PolyForm-[\w-]+|Confluent-Community-1\.0|RSAL-1\.0|FSL-1\.[01][\w-]*)$/i;

/** Classify one SPDX identifier. */
export function classifyId(id: string): LicenceClass {
  const clean = id.trim().replace(/^\(|\)$/g, '');
  if (PUBLIC.test(clean)) return 'public-domain';
  if (PERMISSIVE.test(clean)) return 'permissive';
  if (NETWORK.test(clean)) return 'network-copyleft';
  if (SOURCE_AVAILABLE.test(clean)) return 'source-available';
  if (WEAK.test(clean)) return 'weak-copyleft';
  if (STRONG.test(clean)) return 'strong-copyleft';
  return 'unknown';
}

const RANK: LicenceClass[] = ['public-domain', 'permissive', 'unknown', 'weak-copyleft', 'strong-copyleft', 'source-available', 'network-copyleft'];

/**
 * Classify an SPDX expression. `A OR B` lets the user pick the best branch, so the least restrictive wins.
 * `A AND B` binds to both, so the most restrictive wins.
 */
export function classifyExpression(expr: string | undefined): LicenceClass {
  if (!expr) return 'unknown';
  const text = expr.trim();
  if (/\bOR\b/i.test(text)) {
    const parts = text.split(/\s+OR\s+/i).map(classifyExpression);
    return parts.sort((a, b) => RANK.indexOf(a) - RANK.indexOf(b))[0];
  }
  if (/\bAND\b/i.test(text)) {
    const parts = text.split(/\s+AND\s+/i).map(classifyExpression);
    return parts.sort((a, b) => RANK.indexOf(b) - RANK.indexOf(a))[0];
  }
  return classifyId(text.replace(/\s+WITH\s+.+$/i, ''));
}

export interface LicencePolicy {
  /** SPDX ids that are always acceptable. */
  allow?: string[];
  /** SPDX ids or classes that fail the audit. */
  deny?: string[];
  /** Package names accepted despite their licence, with the reason. */
  exceptions?: { name: string; reason: string }[];
}

export function parsePolicy(text: string): { policy: LicencePolicy; errors: string[] } {
  const errors: string[] = [];
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { policy: {}, errors: ['The licence policy is not valid JSON.'] };
  }
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const strings = (v: unknown, name: string): string[] | undefined => {
    if (v === undefined) return undefined;
    if (!Array.isArray(v) || v.some((x) => typeof x !== 'string' || x.length > 100) || v.length > 500) {
      errors.push(`${name} must be a list of short strings.`);
      return undefined;
    }
    return v as string[];
  };
  const exceptions = Array.isArray(o.exceptions)
    ? (o.exceptions as unknown[]).flatMap((e) => {
        const x = e as Record<string, unknown>;
        if (typeof x?.name === 'string' && typeof x.reason === 'string' && x.reason.trim()) return [{ name: x.name, reason: x.reason }];
        errors.push('Each exception needs a name and a reason.');
        return [];
      })
    : undefined;
  return { policy: { allow: strings(o.allow, 'allow'), deny: strings(o.deny, 'deny'), exceptions }, errors };
}

export interface LicenceRow {
  pkg: Pkg;
  licence: string;
  klass: LicenceClass;
  verdict: 'ok' | 'warn' | 'deny' | 'excepted';
  reason?: string;
}

export function evaluateLicences(pkgs: readonly Pkg[], policy: LicencePolicy = {}): LicenceRow[] {
  const allow = new Set((policy.allow ?? []).map((x) => x.toLowerCase()));
  const deny = new Set((policy.deny ?? []).map((x) => x.toLowerCase()));
  const rows: LicenceRow[] = [];
  const seen = new Set<string>();
  for (const pkg of pkgs) {
    if (seen.has(pkg.purl)) continue;
    seen.add(pkg.purl);
    const licence = pkg.licence ?? 'UNKNOWN';
    const klass = classifyExpression(pkg.licence);
    const exception = policy.exceptions?.find((e) => e.name === pkg.name);
    let verdict: LicenceRow['verdict'] = 'ok';
    if (deny.has(licence.toLowerCase()) || deny.has(klass)) verdict = 'deny';
    else if (allow.has(licence.toLowerCase())) verdict = 'ok';
    else if (['strong-copyleft', 'network-copyleft', 'source-available', 'weak-copyleft'].includes(klass)) verdict = 'warn';
    else if (klass === 'unknown' && pkg.ecosystem === 'npm') verdict = 'warn';
    if (exception && verdict !== 'ok') rows.push({ pkg, licence, klass, verdict: 'excepted', reason: exception.reason });
    else rows.push({ pkg, licence, klass, verdict });
  }
  return rows;
}

const ev = (r: LicenceRow): Evidence => ({
  path: r.pkg.file, startLine: r.pkg.line, endLine: r.pkg.line, kind: 'observed',
  excerpt: `${r.pkg.name}@${r.pkg.version}: ${r.licence} (${r.klass})`,
});

export function licenceDrafts(rows: readonly LicenceRow[]): Draft[] {
  const denied = rows.filter((r) => r.verdict === 'deny');
  const warned = rows.filter((r) => r.verdict === 'warn' && r.klass !== 'unknown');
  const unknown = rows.filter((r) => r.verdict === 'warn' && r.klass === 'unknown');
  const out: Draft[] = [];
  const base = { category: 'supply-chain', whyItMatters: 'Licence terms decide whether you may ship, modify or host the software.', effort: 'M' as const, ownerType: 'legal + engineering', references: ['https://spdx.org/licenses/'] };
  if (denied.length) {
    out.push({
      ...base, rule: 'AS-LIC-001', title: 'Dependency licence is denied by policy', severity: 'high', confidence: 'high', evidence: denied.map(ev),
      impact: 'Shipping this dependency breaks your own licence policy.',
      fix: 'Replace the package, obtain a commercial licence, or record a reasoned exception in the policy file.',
      verification: 'Re-run `archsutra licenses`; no row is denied.', acceptanceCriteria: 'No denied licence without a written exception.',
      caveats: 'Licence text comes from lockfile metadata only. It is not legal advice.',
    });
  }
  if (warned.length) {
    out.push({
      ...base, rule: 'AS-LIC-002', title: 'Dependency under a copyleft or source-available licence', severity: 'medium', confidence: 'medium', evidence: warned.map(ev),
      impact: 'AGPL, SSPL, GPL and BUSL terms can require you to publish source or limit how you host or sell the product.',
      fix: 'Have counsel confirm the terms fit your distribution model, or choose a permissively licensed alternative.',
      verification: 'Each flagged package is reviewed and recorded.', acceptanceCriteria: 'Every copyleft or source-available dependency is approved or replaced.',
      caveats: 'Dynamic or static linking, dual licences and exceptions (for example the GPL classpath exception) change the outcome. Treat this as a review list.',
    });
  }
  if (unknown.length) {
    out.push({
      ...base, rule: 'AS-LIC-003', title: 'Dependency licence is missing from the lockfile', severity: 'low', confidence: 'medium', evidence: unknown.slice(0, 200).map(ev),
      impact: 'You cannot show what licence applies, so a compliance review cannot finish.',
      fix: 'Check the package repository for its licence and record it in the policy file.',
      verification: 'The package licence is confirmed from its source.', acceptanceCriteria: 'No dependency with an unknown licence.',
      caveats: 'Only npm and composer lockfiles carry licence data. Other ecosystems are not covered yet. List capped at 200 rows.',
    });
  }
  return out;
}

/** A NOTICE file listing each third-party package, its version and its declared licence. */
export function renderNotice(name: string, rows: readonly LicenceRow[]): string {
  const sorted = [...rows].sort((a, b) => a.pkg.name.localeCompare(b.pkg.name) || a.pkg.version.localeCompare(b.pkg.version));
  const lines = [`${name}`, '', 'This product includes third-party software. Licence names come from package metadata and are not verified against the licence text.', ''];
  for (const r of sorted) lines.push(`- ${r.pkg.name} ${r.pkg.version} (${r.pkg.ecosystem}): ${r.licence}`);
  return `${lines.join('\n')}\n`;
}
