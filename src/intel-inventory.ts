// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah

import { createHash } from 'node:crypto';
import { readLines } from './fsutil.js';
import { DEV_TOOLING_PATH, TEST_PATH } from './heuristics.js';
import type { Draft } from './rules-extra.js';
import type { Corpus, Evidence, Severity } from './types.js';
import type { EolEntry, IntelBundle } from './intel-bundle.js';
import { compareVersions } from './intel-version.js';

export type StackKind = 'runtime' | 'database' | 'base-image' | 'framework';

export interface StackItem {
  /** endoflife.date product id, so a bundle built from that site matches without a mapping. */
  product: string;
  version: string;
  kind: StackKind;
  path: string;
  line: number;
  /** false for a range such as `>=18`: it says what is allowed, not what runs. */
  exact: boolean;
  purl: string;
  cpe?: string;
}

const IMAGE_PRODUCT: Record<string, [string, StackKind]> = {
  node: ['nodejs', 'runtime'], python: ['python', 'runtime'], golang: ['go', 'runtime'], php: ['php', 'runtime'], ruby: ['ruby', 'runtime'],
  openjdk: ['eclipse-temurin', 'runtime'], 'eclipse-temurin': ['eclipse-temurin', 'runtime'], 'amazoncorretto': ['amazon-corretto', 'runtime'],
  postgres: ['postgresql', 'database'], mysql: ['mysql', 'database'], mariadb: ['mariadb', 'database'], redis: ['redis', 'database'],
  mongo: ['mongodb', 'database'], elasticsearch: ['elasticsearch', 'database'], rabbitmq: ['rabbitmq', 'database'], memcached: ['memcached', 'database'],
  ubuntu: ['ubuntu', 'base-image'], debian: ['debian', 'base-image'], alpine: ['alpine', 'base-image'], nginx: ['nginx', 'base-image'],
};

const TOOL_PRODUCT: Record<string, string> = { nodejs: 'nodejs', node: 'nodejs', python: 'python', ruby: 'ruby', golang: 'go', java: 'eclipse-temurin', php: 'php' };
const LAMBDA: [RegExp, string][] = [[/^nodejs(\d+)\.x$/, 'nodejs'], [/^python(\d+\.\d+)$/, 'python'], [/^java(\d+)$/, 'eclipse-temurin'], [/^dotnet(\d+)$/, 'dotnet'], [/^ruby(\d+\.\d+)$/, 'ruby']];
const KINDS: Record<string, StackKind> = { nodejs: 'runtime', python: 'runtime', go: 'runtime', php: 'runtime', ruby: 'runtime', 'eclipse-temurin': 'runtime', dotnet: 'runtime', 'spring-boot': 'framework' };

function item(product: string, version: string, kind: StackKind, path: string, line: number, exact: boolean): StackItem {
  const v = encodeURIComponent(version);
  return { product, version, kind, path, line, exact, purl: `pkg:generic/${product}@${v}`, cpe: `cpe:2.3:a:*:${product}:${version}:*:*:*:*:*:*:*` };
}

const lead = (s: string): string | undefined => /^v?(\d+(?:\.\d+){0,2})/.exec(s.trim().replace(/^[\^~>=<\s]+/, ''))?.[1];

function fromLine(rel: string, text: string, n: number): StackItem[] {
  const out: StackItem[] = [];
  const base = rel.split('/').pop() ?? rel;
  const trimmed = text.trim();
  if (base === '.nvmrc' || base === '.node-version') {
    const v = lead(trimmed);
    if (v && n === 1) out.push(item('nodejs', v, 'runtime', rel, n, true));
  } else if (base === '.tool-versions') {
    const m = /^(\w+)\s+(?:temurin-|adoptopenjdk-|openjdk-)?(\d[\w.-]*)/.exec(trimmed);
    if (m && TOOL_PRODUCT[m[1]]) out.push(item(TOOL_PRODUCT[m[1]], lead(m[2]) ?? m[2], 'runtime', rel, n, true));
  } else if (base === 'runtime.txt') {
    const m = /^python-(\d+(?:\.\d+){0,2})/.exec(trimmed);
    if (m) out.push(item('python', m[1], 'runtime', rel, n, true));
  } else if (base === 'go.mod') {
    const m = /^go\s+(\d+\.\d+)/.exec(trimmed);
    if (m) out.push(item('go', m[1], 'runtime', rel, n, false));
  } else if (/(^|\/)Dockerfile(\.[\w.-]+)?$|(^|\/)(?:docker-)?compose[\w.-]*\.ya?ml$|\.dockerfile$/i.test(rel)) {
    const m = /^(?:FROM\s+(?:--platform=\S+\s+)?|-?\s*image:\s*['"]?)(?:[\w.-]+(?::\d+)?\/)*([\w.-]+):(\d[\w.-]*)/i.exec(trimmed);
    const mapped = m ? IMAGE_PRODUCT[m[1].toLowerCase()] : undefined;
    if (m && mapped) {
      const v = lead(m[2]);
      if (v) out.push(item(mapped[0], v, mapped[1], rel, n, true));
    }
  } else if (/\.github\/workflows\/.+\.ya?ml$/.test(rel)) {
    const m = /\b(node|python|java|go)-version:\s*(.+)$/.exec(trimmed);
    if (m) {
      const product = { node: 'nodejs', python: 'python', java: 'eclipse-temurin', go: 'go' }[m[1]] as string;
      for (const v of m[2].matchAll(/['"]?(\d+(?:\.\d+)?)(?:\.x|\.\*)?['"]?/g)) out.push(item(product, v[1], 'runtime', rel, n, true));
    }
  } else if (/\.tf$/.test(rel)) {
    const m = /^\s*engine_version\s*=\s*"(\d[\w.]*)"/.exec(text);
    if (m) out.push(item('postgresql', m[1], 'database', rel, n, true));
    const rt = /^\s*runtime\s*=\s*"([a-z0-9.]+)"/.exec(text);
    for (const [re, product] of LAMBDA) {
      const hit = rt && re.exec(rt[1]);
      if (hit) out.push(item(product, hit[1], 'runtime', rel, n, true));
    }
  } else if (/serverless\.ya?ml$/.test(rel)) {
    const rt = /^\s*runtime:\s*([a-z0-9.]+)/.exec(text);
    for (const [re, product] of LAMBDA) {
      const hit = rt && re.exec(rt[1]);
      if (hit) out.push(item(product, hit[1], 'runtime', rel, n, true));
    }
  } else if (base === 'pom.xml') {
    const j = /<(?:java\.version|maven\.compiler\.(?:source|release))>\s*(\d+(?:\.\d+)?)\s*</.exec(text);
    if (j) out.push(item('eclipse-temurin', j[1].replace(/^1\./, ''), 'runtime', rel, n, false));
  } else if (base === 'package.json') {
    const e = /"node"\s*:\s*"([^"]+)"/.exec(text);
    const v = e && lead(e[1]);
    if (v) out.push(item('nodejs', v, 'runtime', rel, n, /^\s*\d/.test(e[1])));
  }
  return out;
}

/** Spring Boot parent version from a pom, which spans lines. */
function springBoot(rel: string, lines: string[]): StackItem[] {
  const joined = lines.join('\n');
  const m = /<parent>[\s\S]*?<artifactId>spring-boot-starter-parent<\/artifactId>[\s\S]*?<version>\s*([\d.]+)/.exec(joined);
  if (!m) return [];
  const line = joined.slice(0, joined.indexOf('spring-boot-starter-parent')).split('\n').length;
  return [item('spring-boot', lead(m[1]) as string, 'framework', rel, line, true)];
}

const CANDIDATE = /(^|\/)(\.nvmrc|\.node-version|\.tool-versions|runtime\.txt|go\.mod|pom\.xml|package\.json|serverless\.ya?ml|Dockerfile[\w.-]*|[\w.-]*\.dockerfile|(?:docker-)?compose[\w.-]*\.ya?ml|[\w./-]+\.tf|\.github\/workflows\/[^/]+\.ya?ml)$/i;

/** Find every runtime, database, base image and framework the repository names, with file and line. */
export async function inventory(corpus: Corpus): Promise<StackItem[]> {
  const items: StackItem[] = [];
  for (const f of corpus.files) {
    const isWorkflow = /\.github\/workflows\/[^/]+\.ya?ml$/i.test(f.rel);
    if (!CANDIDATE.test(f.rel) || TEST_PATH.test(f.rel) || (!isWorkflow && DEV_TOOLING_PATH.test(f.rel)) || /(^|\/)node_modules\//.test(f.rel)) continue;
    const lines = await readLines(f);
    if (!lines) continue;
    lines.forEach((l, i) => {
      if (l.length < 400) items.push(...fromLine(f.rel, l, i + 1));
    });
    if (f.rel.endsWith('pom.xml')) items.push(...springBoot(f.rel, lines));
  }
  const seen = new Set<string>();
  return items.filter((i) => {
    const k = `${i.product}@${i.version}|${i.path}|${i.line}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

export interface EolRow {
  item: StackItem;
  status: 'eol' | 'eol-soon' | 'supported' | 'unknown';
  cycle?: string;
  eolDate?: string;
  /** Days since end-of-life (positive) or until it (negative). */
  days?: number;
  support?: string | false;
  /** Newest cycle in the bundle that is still supported. */
  next?: string;
}

export const SOON_DAYS = 180;

function cycleFor(item: StackItem, entries: readonly EolEntry[]): EolEntry | undefined {
  return entries
    .filter((e) => e.product === item.product && (item.version === e.cycle || item.version.startsWith(`${e.cycle}.`)))
    .sort((a, b) => b.cycle.length - a.cycle.length)[0];
}

export function evaluateEol(items: readonly StackItem[], bundle: IntelBundle | undefined, now: Date): EolRow[] {
  return items.map((item): EolRow => {
    const entry = bundle ? cycleFor(item, bundle.eol) : undefined;
    if (!bundle || !entry) return { item, status: 'unknown' };
    const supported = bundle.eol
      .filter((e) => e.product === item.product && (e.eol === false || Date.parse(e.eol) > now.getTime()))
      .sort((a, b) => compareVersions(b.cycle, a.cycle));
    const next = supported[0]?.cycle;
    if (entry.eol === false) return { item, status: 'supported', cycle: entry.cycle, support: entry.support, next };
    const days = Math.floor((now.getTime() - Date.parse(entry.eol)) / 86_400_000);
    const status = days >= 0 ? 'eol' : days >= -SOON_DAYS ? 'eol-soon' : 'supported';
    return { item, status, cycle: entry.cycle, eolDate: entry.eol, days, support: entry.support, next };
  });
}

function describe(r: EolRow): string {
  const what = `${r.item.product} ${r.item.version}`;
  const move = r.next ? ` Supported cycle: ${r.next}.` : '';
  return r.status === 'eol'
    ? `${what} reached end-of-life on ${r.eolDate} (${r.days} days ago).${move}`
    : `${what} reaches end-of-life on ${r.eolDate} (in ${-(r.days ?? 0)} days).${move}`;
}

const rowEvidence = (r: EolRow): Evidence => ({ path: r.item.path, startLine: r.item.line, endLine: r.item.line, kind: 'observed', excerpt: describe(r) });

export function eolDrafts(rows: readonly EolRow[]): Draft[] {
  const exactEol = rows.filter((r) => r.status === 'eol' && r.item.exact);
  const soon = rows.filter((r) => r.status === 'eol-soon' && r.item.exact);
  const declared = rows.filter((r) => r.status === 'eol' && !r.item.exact);
  const out: Draft[] = [];
  const common = {
    category: 'supply-chain', effort: 'M' as const, ownerType: 'platform engineering',
    whyItMatters: 'Software past end-of-life gets no security fixes, so every new flaw stays open.',
    verification: 'Re-run `archsutra inventory --intel <bundle>`; the product no longer appears as end-of-life.',
    references: ['https://endoflife.date/'],
  };
  if (exactEol.length) {
    const old = exactEol.some((r) => (r.days ?? 0) > 365);
    const severity: Severity = old && exactEol.some((r) => r.item.kind !== 'base-image') ? 'high' : 'medium';
    out.push({
      ...common, rule: 'AS-EOL-001', title: 'Runtime, database or base image is past end-of-life', severity, confidence: 'high', evidence: exactEol.map(rowEvidence),
      impact: 'The version in use no longer receives security patches.',
      fix: 'Upgrade to a supported cycle (named in each row), test, and update the pinned version.',
      acceptanceCriteria: 'No pinned product is past its end-of-life date.',
      caveats: 'Dates come from the intel bundle (endoflife.date). Vendors with paid extended support may still patch an old cycle.',
    });
  }
  if (soon.length) {
    out.push({
      ...common, rule: 'AS-EOL-002', title: `Support ends within ${SOON_DAYS} days`, severity: 'low', confidence: 'high', evidence: soon.map(rowEvidence),
      impact: 'Upgrade work needs a plan before the date arrives.',
      fix: 'Schedule the upgrade. `archsutra inventory --ics` writes the dates to a calendar file.',
      acceptanceCriteria: 'Each product has an upgrade owner and date.',
      caveats: 'Dates come from the intel bundle.',
    });
  }
  if (declared.length) {
    out.push({
      ...common, rule: 'AS-EOL-003', title: 'Declared minimum version is past end-of-life', severity: 'info', confidence: 'medium', evidence: declared.map(rowEvidence),
      impact: 'The project still claims support for a version that gets no fixes.',
      fix: 'Raise the minimum (engines, go directive, compiler target) to a supported cycle.',
      acceptanceCriteria: 'Declared minimums are supported cycles.',
      caveats: 'A range says what is allowed, not what runs.',
    });
  }
  return out;
}

const ics = (s: string): string => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const day = (iso: string): string => iso.slice(0, 10).replace(/-/g, '');

/** Calendar entries for products that reach end-of-life in the next year. Opens in any calendar app. */
export function renderIcs(rows: readonly EolRow[], now: Date): string {
  const upcoming = rows.filter((r) => r.eolDate && r.days !== undefined && r.days < 0 && r.days >= -366);
  const seen = new Set<string>();
  const events: string[] = [];
  for (const r of upcoming) {
    const key = `${r.item.product}@${r.cycle}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const uid = `${createHash('sha256').update(key).digest('hex').slice(0, 24)}@archsutra`;
    events.push(['BEGIN:VEVENT', `UID:${uid}`, `DTSTAMP:${now.toISOString().replace(/[-:]|\.\d+/g, '')}`, `DTSTART;VALUE=DATE:${day(r.eolDate as string)}`,
      `SUMMARY:${ics(`End of life: ${r.item.product} ${r.cycle}`)}`, `DESCRIPTION:${ics(describe(r))}`, 'END:VEVENT'].join('\r\n'));
  }
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ArchSutra AI//EOL calendar//EN', 'CALSCALE:GREGORIAN', ...events, 'END:VCALENDAR', ''].join('\r\n');
}
