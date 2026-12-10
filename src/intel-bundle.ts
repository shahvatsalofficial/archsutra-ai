// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah

import fs from 'node:fs/promises';
import { sha256, signBytes, verifyEnvelope, type ReportEnvelope } from './sign.js';
import type { AffectedRange } from './intel-version.js';

/** The intel bundle format. See docs/decisions/0001-intel-bundle.md. */
export const BUNDLE_SCHEMA = 'archsutra-intel/1';
export const BUNDLE_PAYLOAD_TYPE = 'application/vnd.archsutra.intel+json';
export const DEFAULT_MAX_AGE_DAYS = 7;
/** A bundle file bigger than this is refused before parsing. */
export const MAX_BUNDLE_BYTES = 512 * 1024 * 1024;

export type AdvisorySeverity = 'critical' | 'high' | 'medium' | 'low';

export interface Advisory {
  id: string;
  aliases?: string[];
  ecosystem: string;
  package: string;
  summary?: string;
  severity?: AdvisorySeverity;
  /** OpenSSF malicious-packages record (`MAL-` id). */
  malicious?: boolean;
  affected: AffectedRange[];
  versions?: string[];
  references?: string[];
}

export interface EolEntry {
  product: string;
  cycle: string;
  /** ISO date, or false when the cycle has no end-of-life date yet. */
  eol: string | false;
  support?: string | false;
  latest?: string;
  lts?: boolean;
}

export interface BundleSource {
  id: string;
  name: string;
  licence: string;
  url: string;
  retrievedAt?: string;
}

export interface IntelBundle {
  schema: typeof BUNDLE_SCHEMA;
  /** Rises with every build. A lower number than one already seen is a downgrade. */
  sequence: number;
  createdAt: string;
  /** After this moment the bundle is refused, which limits replay of an old signed file. */
  expiresAt?: string;
  sources: BundleSource[];
  advisories: Advisory[];
  /** CVE ids on the CISA Known Exploited Vulnerabilities list. */
  kev: string[];
  /** CVE id to EPSS probability, 0 to 1. */
  epss: Record<string, number>;
  eol: EolEntry[];
}

export type Validation = { ok: true; bundle: IntelBundle } | { ok: false; errors: string[] };

const isObj = (v: unknown): v is Record<string, unknown> => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const isStr = (v: unknown, max = 4000): v is string => typeof v === 'string' && v.length > 0 && v.length <= max;
const isDate = (v: unknown): boolean => typeof v === 'string' && v.length <= 40 && !Number.isNaN(Date.parse(v));

/** Validate type, length and bounds of every field. Nothing from a bundle is trusted before this passes. */
export function validateBundle(input: unknown): Validation {
  const errors: string[] = [];
  if (!isObj(input)) return { ok: false, errors: ['bundle is not an object'] };
  if (input.schema !== BUNDLE_SCHEMA) errors.push(`schema must be "${BUNDLE_SCHEMA}"`);
  if (!Number.isInteger(input.sequence) || (input.sequence as number) < 0) errors.push('sequence must be a non-negative integer');
  if (!isDate(input.createdAt)) errors.push('createdAt must be a date');
  if (input.expiresAt !== undefined && !isDate(input.expiresAt)) errors.push('expiresAt must be a date');
  for (const key of ['sources', 'advisories', 'kev', 'eol'] as const) if (!Array.isArray(input[key])) errors.push(`${key} must be an array`);
  if (!isObj(input.epss)) errors.push('epss must be an object');
  if (errors.length) return { ok: false, errors };

  (input.sources as unknown[]).forEach((s, i) => {
    if (!isObj(s) || !isStr(s.id, 80) || !isStr(s.name, 200) || !isStr(s.licence, 200) || !isStr(s.url, 500)) errors.push(`sources[${i}] needs id, name, licence and url`);
  });
  (input.advisories as unknown[]).forEach((a, i) => {
    if (!isObj(a) || !isStr(a.id, 200) || !isStr(a.ecosystem, 80) || !isStr(a.package, 500) || !Array.isArray(a.affected)) {
      errors.push(`advisories[${i}] needs id, ecosystem, package and affected`);
      return;
    }
    if (a.severity !== undefined && !['critical', 'high', 'medium', 'low'].includes(a.severity as string)) errors.push(`advisories[${i}].severity is not valid`);
    for (const r of a.affected as unknown[]) {
      if (!isObj(r) || !isStr(r.type, 20) || !Array.isArray(r.events) || r.events.length > 1000) errors.push(`advisories[${i}].affected is not valid`);
    }
    if (a.versions !== undefined && (!Array.isArray(a.versions) || a.versions.length > 100000 || a.versions.some((v: unknown) => !isStr(v, 200)))) errors.push(`advisories[${i}].versions is not valid`);
  });
  (input.kev as unknown[]).forEach((k, i) => {
    if (!isStr(k, 40)) errors.push(`kev[${i}] is not a CVE id`);
  });
  for (const [cve, score] of Object.entries(input.epss as Record<string, unknown>)) {
    if (typeof score !== 'number' || score < 0 || score > 1) errors.push(`epss ${cve.slice(0, 40)} must be 0 to 1`);
  }
  (input.eol as unknown[]).forEach((e, i) => {
    if (!isObj(e) || !isStr(e.product, 100) || !isStr(e.cycle, 100) || !(e.eol === false || isDate(e.eol))) errors.push(`eol[${i}] needs product, cycle and eol`);
  });
  return errors.length > 50 ? { ok: false, errors: [...errors.slice(0, 50), `${errors.length - 50} more`] } : errors.length ? { ok: false, errors } : { ok: true, bundle: input as unknown as IntelBundle };
}

export type TrustState = 'verified' | 'unsigned' | 'bad-signature' | 'needs-key';

export interface LoadOptions {
  publicKeyPem?: string;
  now?: Date;
  maxAgeDays?: number;
  /** Refuse a bundle with a lower sequence than this (downgrade guard). */
  minSequence?: number;
}

export interface LoadResult {
  ok: boolean;
  trust: TrustState;
  bundle?: IntelBundle;
  sha256?: string;
  ageDays?: number;
  stale: boolean;
  expired: boolean;
  downgrade: boolean;
  errors: string[];
  warnings: string[];
}

function fail(trust: TrustState, errors: string[], extra: Partial<LoadResult> = {}): LoadResult {
  return { ok: false, trust, stale: false, expired: false, downgrade: false, errors, warnings: [], ...extra };
}

/**
 * Read a bundle from disk without touching the network.
 * Every failure mode returns a result with `ok: false` and a plain message. None of them degrades to a silent pass.
 */
export async function loadBundle(file: string, opts: LoadOptions = {}): Promise<LoadResult> {
  let raw: Buffer;
  try {
    const fh = await fs.open(file, 'r');
    try {
      const stat = await fh.stat();
      if (!stat.isFile()) return fail('unsigned', [`${file} is not a file`]);
      if (stat.size > MAX_BUNDLE_BYTES) return fail('unsigned', [`${file} is larger than ${MAX_BUNDLE_BYTES} bytes`]);
      raw = await fh.readFile();
    } finally {
      await fh.close();
    }
  } catch {
    return fail('unsigned', [`Cannot read the intel bundle at ${file}`]);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw.toString('utf8'));
  } catch {
    return fail('unsigned', ['The intel bundle is not valid JSON (truncated or partial download?)']);
  }
  let trust: TrustState = 'unsigned';
  let payload: unknown = parsed;
  let digest = sha256(raw);
  const warnings: string[] = [];
  if (isObj(parsed) && typeof parsed.payloadType === 'string' && typeof parsed.payload === 'string') {
    if (!opts.publicKeyPem) return fail('needs-key', ['The bundle is signed. Pass --key <public.pem> to verify it, or use an unsigned bundle you built yourself.']);
    const verdict = verifyEnvelope(parsed as unknown as ReportEnvelope, opts.publicKeyPem);
    if (!verdict.ok || parsed.payloadType !== BUNDLE_PAYLOAD_TYPE) return fail('bad-signature', ['The bundle signature does not verify. Do not use this file.']);
    trust = 'verified';
    digest = sha256(verdict.payload);
    try {
      payload = JSON.parse(verdict.payload.toString('utf8'));
    } catch {
      return fail('bad-signature', ['The signed payload is not valid JSON.']);
    }
  } else {
    warnings.push('The bundle is not signed. Its origin is not verified.');
  }
  const checked = validateBundle(payload);
  if (!checked.ok) return fail(trust, checked.errors, { sha256: digest, warnings });
  const bundle = checked.bundle;
  const now = opts.now ?? new Date();
  const ageDays = Math.floor((now.getTime() - Date.parse(bundle.createdAt)) / 86_400_000);
  const maxAge = opts.maxAgeDays ?? DEFAULT_MAX_AGE_DAYS;
  const expired = bundle.expiresAt !== undefined && Date.parse(bundle.expiresAt) < now.getTime();
  const downgrade = opts.minSequence !== undefined && bundle.sequence < opts.minSequence;
  const stale = ageDays > maxAge;
  const errors: string[] = [];
  if (expired) errors.push(`The bundle expired on ${bundle.expiresAt}. Build or fetch a new one.`);
  if (downgrade) errors.push(`Bundle sequence ${bundle.sequence} is lower than the minimum ${opts.minSequence}. This looks like a downgrade.`);
  if (ageDays < -1) errors.push('The bundle createdAt is in the future.');
  if (stale) warnings.push(`The bundle is ${ageDays} days old (limit ${maxAge}). Results may miss recent advisories.`);
  return { ok: errors.length === 0, trust, bundle, sha256: digest, ageDays, stale, expired, downgrade, errors, warnings };
}

/** Serialise a bundle to canonical bytes and sign it. The private key is read by the caller and never stored. */
export function signBundle(bundle: IntelBundle, privatePem: string): ReportEnvelope {
  return signBytes(Buffer.from(`${JSON.stringify(bundle)}\n`, 'utf8'), privatePem, BUNDLE_PAYLOAD_TYPE);
}

export function emptyBundle(now: Date, sequence = 1): IntelBundle {
  return { schema: BUNDLE_SCHEMA, sequence, createdAt: now.toISOString(), sources: [], advisories: [], kev: [], epss: {}, eol: [] };
}
