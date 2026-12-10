// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah

import { BUNDLE_SCHEMA, validateBundle, type Advisory, type AdvisorySeverity, type BundleSource, type EolEntry, type IntelBundle } from './intel-bundle.js';
import type { Pkg } from './intel-lockfiles.js';
import type { AffectedRange } from './intel-version.js';
import { UsageError } from './write.js';

export interface Endpoints {
  osv: string;
  kev: string;
  epss: string;
  eol: string;
}

export const DEFAULT_ENDPOINTS: Endpoints = {
  osv: 'https://api.osv.dev',
  kev: 'https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json',
  epss: 'https://api.first.org/data/v1/epss',
  eol: 'https://endoflife.date/api',
};

export interface SyncOptions {
  now: Date;
  sequence: number;
  endpoints?: Endpoints;
  fetchImpl?: typeof fetch;
  /** Called with every URL before it is contacted, so the command can print them. */
  onUrl?: (url: string) => void;
  /** Endoflife.date product ids to fetch. */
  products?: string[];
  /** Most vulnerability records fetched in one run. */
  maxAdvisories?: number;
}

const MAX_BODY = 64 * 1024 * 1024;
const TIMEOUT_MS = 30_000;

export const SOURCES: readonly BundleSource[] = [
  { id: 'osv', name: 'OSV (includes GitHub Advisory Database and OpenSSF malicious-packages)', licence: 'CC-BY-4.0 and Apache-2.0 (per source)', url: 'https://osv.dev/' },
  { id: 'cisa-kev', name: 'CISA Known Exploited Vulnerabilities catalog', licence: 'US Government work, public domain', url: 'https://www.cisa.gov/known-exploited-vulnerabilities-catalog' },
  { id: 'first-epss', name: 'FIRST Exploit Prediction Scoring System', licence: 'free use with attribution to FIRST', url: 'https://www.first.org/epss/' },
  { id: 'endoflife-date', name: 'endoflife.date', licence: 'MIT', url: 'https://endoflife.date/' },
];

async function getJson(url: string, opts: SyncOptions, init?: RequestInit): Promise<unknown> {
  opts.onUrl?.(url);
  const f = opts.fetchImpl ?? fetch;
  let res: Response;
  try {
    res = await f(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS), redirect: 'error', headers: { accept: 'application/json', 'user-agent': 'archsutra-ai-intel-sync', ...(init?.headers ?? {}) } });
  } catch (err) {
    throw new Error(`Could not reach ${new URL(url).host}: ${(err as Error).message}`);
  }
  if (!res.ok) throw new Error(`${new URL(url).host} answered ${res.status} for ${url}`);
  const declared = Number(res.headers.get('content-length') ?? 0);
  if (declared > MAX_BODY) throw new Error(`${url} is larger than ${MAX_BODY} bytes`);
  const text = await res.text();
  if (text.length > MAX_BODY) throw new Error(`${url} is larger than ${MAX_BODY} bytes`);
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`${url} did not return JSON`);
  }
}

const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const s = (v: unknown, max = 2000): string | undefined => (typeof v === 'string' && v.length > 0 ? v.slice(0, max) : undefined);

function severityOf(v: Record<string, unknown>): AdvisorySeverity | undefined {
  const label = s(obj(v.database_specific).severity)?.toLowerCase();
  if (label === 'critical' || label === 'high' || label === 'low') return label;
  if (label === 'moderate' || label === 'medium') return 'medium';
  return undefined;
}

/** Convert one OSV record into advisories, one per affected package that appears in `wanted`. */
export function osvToAdvisories(raw: unknown, wanted: ReadonlySet<string>): Advisory[] {
  const v = obj(raw);
  const id = s(v.id, 200);
  if (!id) return [];
  const out: Advisory[] = [];
  for (const a of arr(v.affected)) {
    const aff = obj(a);
    const pkg = obj(aff.package);
    const ecosystem = s(pkg.ecosystem, 80)?.split(':')[0];
    const name = s(pkg.name, 500);
    if (!ecosystem || !name || !wanted.has(`${ecosystem}\u0000${name}`)) continue;
    const ranges: AffectedRange[] = arr(aff.ranges).map((r) => {
      const range = obj(r);
      return { type: s(range.type, 20) ?? 'ECOSYSTEM', events: arr(range.events).slice(0, 1000).map((e) => {
        const ev = obj(e);
        return { introduced: s(ev.introduced, 200), fixed: s(ev.fixed, 200), last_affected: s(ev.last_affected, 200), limit: s(ev.limit, 200) };
      }).map((e) => Object.fromEntries(Object.entries(e).filter(([, x]) => x !== undefined))) };
    });
    const versions = arr(aff.versions).filter((x): x is string => typeof x === 'string' && x.length <= 200).slice(0, 100_000);
    out.push({
      id,
      aliases: arr(v.aliases).filter((x): x is string => typeof x === 'string' && x.length <= 200).slice(0, 50),
      ecosystem,
      package: name,
      summary: s(v.summary, 300),
      severity: severityOf(v),
      malicious: id.startsWith('MAL-'),
      affected: ranges,
      versions: versions.length ? versions : undefined,
      references: arr(v.references).map((r) => s(obj(r).url, 500)).filter((x): x is string => Boolean(x)).slice(0, 5),
    });
  }
  return out;
}

async function pool<T, R>(items: readonly T[], size: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  const worker = async (): Promise<void> => {
    while (next < items.length) {
      const i = next++;
      results[i] = await fn(items[i]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, worker));
  return results;
}

/**
 * Build a bundle for the packages and products of one project.
 * This is the only code that opens a socket for intel. It sends package names and versions to the OSV API.
 */
export async function buildBundle(pkgs: readonly Pkg[], opts: SyncOptions): Promise<IntelBundle> {
  const ep = opts.endpoints ?? DEFAULT_ENDPOINTS;
  const unique = [...new Map(pkgs.map((p) => [`${p.ecosystem}\u0000${p.name}\u0000${p.version}`, p])).values()];
  const wanted = new Set(unique.map((p) => `${p.ecosystem}\u0000${p.name}`));
  const ids = new Set<string>();
  for (let i = 0; i < unique.length; i += 1000) {
    const chunk = unique.slice(i, i + 1000);
    const body = JSON.stringify({ queries: chunk.map((p) => ({ version: p.version, package: { name: p.name, ecosystem: p.ecosystem } })) });
    const res = obj(await getJson(`${ep.osv}/v1/querybatch`, opts, { method: 'POST', body, headers: { 'content-type': 'application/json' } }));
    for (const r of arr(res.results)) for (const v of arr(obj(r).vulns)) {
      const id = s(obj(v).id, 200);
      if (id) ids.add(id);
    }
  }
  const limit = opts.maxAdvisories ?? 5000;
  if (ids.size > limit) throw new UsageError(`${ids.size} advisories match, which is over the limit of ${limit}. Raise it with --max-advisories.`);
  const records = await pool([...ids], 8, (id) => getJson(`${ep.osv}/v1/vulns/${encodeURIComponent(id)}`, opts));
  const advisories = records.flatMap((r) => osvToAdvisories(r, wanted));

  const cves = [...new Set(advisories.flatMap((a) => [a.id, ...(a.aliases ?? [])]).filter((x) => /^CVE-\d{4}-\d{4,}$/.test(x)))];
  let kev: string[] = [];
  const epss: Record<string, number> = {};
  if (cves.length) {
    const feed = obj(await getJson(ep.kev, opts));
    const want = new Set(cves);
    kev = arr(feed.vulnerabilities).map((x) => s(obj(x).cveID, 40)).filter((x): x is string => Boolean(x) && want.has(x as string));
    for (let i = 0; i < cves.length; i += 100) {
      const res = obj(await getJson(`${ep.epss}?cve=${cves.slice(i, i + 100).join(',')}`, opts));
      for (const row of arr(res.data)) {
        const r = obj(row);
        const cve = s(r.cve, 40);
        const score = Number(r.epss);
        if (cve && Number.isFinite(score) && score >= 0 && score <= 1) epss[cve] = score;
      }
    }
  }
  const eol: EolEntry[] = [];
  for (const product of opts.products ?? []) {
    if (!/^[a-z0-9][a-z0-9.-]{0,60}$/.test(product)) continue;
    for (const row of arr(await getJson(`${ep.eol}/${product}.json`, opts))) {
      const r = obj(row);
      const cycle = s(r.cycle ?? undefined, 100) ?? (typeof r.cycle === 'number' ? String(r.cycle) : undefined);
      const end = r.eol === false ? false : s(r.eol, 40);
      if (!cycle || end === undefined) continue;
      eol.push({ product, cycle, eol: end, support: r.support === false ? false : s(r.support, 40), latest: s(r.latest, 100), lts: r.lts === true || typeof r.lts === 'string' ? true : undefined });
    }
  }
  const bundle: IntelBundle = {
    schema: BUNDLE_SCHEMA, sequence: opts.sequence, createdAt: opts.now.toISOString(),
    expiresAt: new Date(opts.now.getTime() + 30 * 86_400_000).toISOString(),
    sources: SOURCES.map((x) => ({ ...x, retrievedAt: opts.now.toISOString() })),
    advisories, kev, epss, eol,
  };
  const checked = validateBundle(bundle);
  if (!checked.ok) throw new Error(`Built bundle failed validation: ${checked.errors.slice(0, 3).join('; ')}`);
  return bundle;
}
