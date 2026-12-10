// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah

import { promises as fs } from 'node:fs';
import path from 'node:path';
import { collectPackages, importHints } from './intel-analyze.js';
import { runAudit } from './audit.js';
import { answerQuestion } from './intel-ask.js';
import { matchPackages } from './intel-match.js';
import { runPublishCheck } from './intel-response.js';
import { buildOpenVex } from './intel-vex.js';
import { buildBrief, recordTrend, renderBriefMarkdown } from './intel-watch.js';
import type { Finding } from './types.js';
import { DEFAULT_MAX_AGE_DAYS, loadBundle, signBundle, type LoadResult } from './intel-bundle.js';
import { evaluateEol, inventory, renderIcs } from './intel-inventory.js';
import { evaluateLicences, parsePolicy, renderNotice, type LicenceRow } from './intel-licence.js';
import { cycloneDx, spdx } from './intel-sbom.js';
import { buildBundle, DEFAULT_ENDPOINTS } from './intel-sync.js';
import { walk, type WalkOptions } from './fsutil.js';
import { UsageError, type ReportFile } from './write.js';

export type Flags = Record<string, string | boolean>;

export interface Result {
  code: number;
  data: unknown;
  text: string;
}

export interface Ctx {
  flags: Flags;
  pos: string[];
  target: string;
  limits: WalkOptions;
  dry: boolean;
  toolVersion: string;
  now: Date;
  save: (root: string, outDir: string, files: ReportFile[]) => Promise<unknown>;
  /** Where to print each URL `intel-sync` contacts. */
  log: (line: string) => void;
}

const OK = 0;
const FINDINGS = 1;
const VERIFY_FAILED = 4;

async function readKey(flags: Flags, name: string): Promise<string | undefined> {
  if (flags[name] === undefined) return undefined;
  const file = path.resolve(String(flags[name]));
  try {
    return await fs.readFile(file, 'utf8');
  } catch {
    throw new UsageError(`Cannot read the key file ${file}`);
  }
}

function numberFlag(flags: Flags, name: string, integer = true): number | undefined {
  if (flags[name] === undefined) return undefined;
  const n = Number(flags[name]);
  if (!Number.isFinite(n) || n < 0 || (integer && !Number.isInteger(n))) throw new UsageError(`--${name} must be a non-negative whole number.`);
  return n;
}

/** Read the bundle named by --intel (or ARCHSUTRA_INTEL). Returns undefined when none is named. */
export async function loadIntelFlag(flags: Flags, now: Date = new Date()): Promise<LoadResult | undefined> {
  const named = flags.intel === undefined ? process.env.ARCHSUTRA_INTEL : String(flags.intel);
  if (!named) return undefined;
  return loadBundle(path.resolve(named), {
    publicKeyPem: await readKey(flags, 'intel-key'),
    now,
    maxAgeDays: numberFlag(flags, 'max-age') ?? DEFAULT_MAX_AGE_DAYS,
    minSequence: numberFlag(flags, 'min-sequence'),
  });
}

function summary(file: string, r: LoadResult): { data: Record<string, unknown>; text: string } {
  const b = r.bundle;
  const data = {
    file, ok: r.ok, trust: r.trust, sha256: r.sha256, sequence: b?.sequence, createdAt: b?.createdAt, expiresAt: b?.expiresAt, ageDays: r.ageDays,
    stale: r.stale, expired: r.expired, downgrade: r.downgrade,
    advisories: b?.advisories.length, kev: b?.kev.length, epss: b ? Object.keys(b.epss).length : undefined, eol: b?.eol.length,
    sources: b?.sources.map((s) => ({ id: s.id, licence: s.licence })), errors: r.errors, warnings: r.warnings,
  };
  const lines = [
    `${r.ok ? 'OK  ' : 'FAIL'} ${file}`,
    `trust: ${r.trust}${r.sha256 ? `  sha256: ${r.sha256}` : ''}`,
    ...(b ? [`sequence ${b.sequence}, created ${b.createdAt}${b.expiresAt ? `, expires ${b.expiresAt}` : ''}, ${r.ageDays} day(s) old`, `${b.advisories.length} advisories, ${b.kev.length} KEV, ${Object.keys(b.epss).length} EPSS scores, ${b.eol.length} end-of-life cycles`, `sources: ${b.sources.map((x) => `${x.id} (${x.licence})`).join('; ') || 'none'}`] : []),
    ...r.errors.map((e) => `error: ${e}`),
    ...r.warnings.map((w) => `warning: ${w}`),
  ];
  return { data, text: lines.join('\n') };
}

export async function intelVerify(ctx: Ctx, statusOnly: boolean): Promise<Result> {
  const file = ctx.pos[0];
  if (!file) throw new UsageError(`Use: archsutra intel-${statusOnly ? 'status' : 'verify'} <bundle.json> [--key <public.pem>] [--max-age <days>] [--min-sequence <n>]`);
  const result = await loadBundle(path.resolve(file), {
    publicKeyPem: await readKey(ctx.flags, 'key'),
    now: ctx.now,
    maxAgeDays: numberFlag(ctx.flags, 'max-age') ?? DEFAULT_MAX_AGE_DAYS,
    minSequence: numberFlag(ctx.flags, 'min-sequence'),
  });
  const { data, text } = summary(path.resolve(file), result);
  return { code: result.ok || statusOnly ? OK : VERIFY_FAILED, data, text };
}

export async function intelSync(ctx: Ctx): Promise<Result> {
  const root = ctx.target;
  const corpus = await walk(root, ctx.limits);
  const scan = await collectPackages(corpus);
  const items = await inventory(corpus);
  const products = [...new Set(items.map((i) => i.product))];
  const urls: string[] = [];
  const bundle = await buildBundle(scan.pkgs, {
    now: ctx.now,
    sequence: Math.floor(ctx.now.getTime() / 1000),
    products,
    maxAdvisories: numberFlag(ctx.flags, 'max-advisories'),
    onUrl: (u) => {
      urls.push(u);
      ctx.log(`contacting ${u}`);
    },
  });
  const outDir = path.resolve(root, String(ctx.flags.output ?? path.join('.archsutra', 'intel')));
  const rel = path.relative(root, outDir);
  if (rel.startsWith('..') || path.isAbsolute(rel)) throw new UsageError('--output must stay inside the project directory.');
  const priv = await readKey(ctx.flags, 'sign');
  const files: ReportFile[] = [];
  if (priv) files.push({ path: 'bundle.dsse.json', content: `${JSON.stringify(signBundle(bundle, priv), null, 2)}\n` });
  else files.push({ path: 'bundle.json', content: `${JSON.stringify(bundle)}\n` });
  await ctx.save(root, outDir, files);
  const text = `${ctx.dry ? 'Would write' : 'Wrote'} ${path.join(outDir, files[0].path)} (${priv ? 'signed' : 'unsigned'}): ${bundle.advisories.length} advisories for ${scan.pkgs.length} package versions, ${bundle.kev.length} KEV, ${bundle.eol.length} end-of-life cycles.\nSent package names and versions to ${DEFAULT_ENDPOINTS.osv.replace('https://', '')}. Contacted ${urls.length} URL(s).`;
  return { code: OK, data: { file: path.join(outDir, files[0].path), signed: Boolean(priv), advisories: bundle.advisories.length, urls }, text };
}

async function packages(ctx: Ctx) {
  const corpus = await walk(ctx.target, ctx.limits);
  return { corpus, scan: await collectPackages(corpus) };
}

export async function sbomCommand(ctx: Ctx): Promise<Result> {
  const format = String(ctx.flags['sbom-format'] ?? 'cyclonedx');
  if (!['cyclonedx', 'spdx'].includes(format)) throw new UsageError('--sbom-format must be cyclonedx or spdx.');
  const { scan } = await packages(ctx);
  const input = { name: path.basename(ctx.target) || 'project', toolVersion: ctx.toolVersion, pkgs: scan.pkgs, now: ctx.now };
  const doc = format === 'spdx' ? spdx(input) : cycloneDx(input);
  const body = `${JSON.stringify(doc, null, 2)}\n`;
  if (ctx.flags.output === undefined) return { code: OK, data: doc, text: body.trimEnd() };
  const outDir = path.resolve(ctx.target, String(ctx.flags.output));
  const name = format === 'spdx' ? 'sbom.spdx.json' : 'sbom.cdx.json';
  await ctx.save(ctx.target, outDir, [{ path: name, content: body }]);
  return { code: OK, data: { file: path.join(outDir, name), components: scan.pkgs.length }, text: `${ctx.dry ? 'Would write' : 'Wrote'} ${path.join(outDir, name)} (${scan.pkgs.length} components)` };
}

export async function inventoryCommand(ctx: Ctx): Promise<Result> {
  const corpus = await walk(ctx.target, ctx.limits);
  const items = await inventory(corpus);
  const intel = await loadIntelFlag(ctx.flags, ctx.now);
  const rows = evaluateEol(items, intel?.ok ? intel.bundle : undefined, ctx.now);
  if (ctx.flags.ics) {
    const ics = renderIcs(rows, ctx.now);
    if (ctx.flags.output === undefined) return { code: OK, data: { ics }, text: ics.trimEnd() };
    const outDir = path.resolve(ctx.target, String(ctx.flags.output));
    await ctx.save(ctx.target, outDir, [{ path: 'eol-calendar.ics', content: ics }]);
    return { code: OK, data: { file: path.join(outDir, 'eol-calendar.ics') }, text: `${ctx.dry ? 'Would write' : 'Wrote'} ${path.join(outDir, 'eol-calendar.ics')}` };
  }
  const head = 'PRODUCT           VERSION  KIND        STATUS     EOL          WHERE';
  const lines = rows.map((r) => `${r.item.product.padEnd(17)} ${r.item.version.padEnd(8)} ${r.item.kind.padEnd(11)} ${r.status.padEnd(10)} ${(r.eolDate ?? '-').padEnd(12)} ${r.item.path}:${r.item.line}${r.item.exact ? '' : ' (declared range)'}`);
  const notes = [
    intel ? '' : 'No intel bundle given (--intel <file>), so end-of-life status is unknown, not clean.',
    ...(intel?.errors ?? []).map((e) => `intel: ${e}`),
    ...(intel?.warnings ?? []).map((w) => `intel: ${w}`),
  ].filter(Boolean);
  const text = rows.length ? [head, ...lines, ...notes].join('\n') : ['No runtime, database, base image or framework versions found.', ...notes].join('\n');
  const eolCount = rows.filter((r) => r.status === 'eol').length;
  return { code: OK, data: { inventory: rows.map((r) => ({ ...r.item, status: r.status, cycle: r.cycle, eol: r.eolDate, next: r.next })), intel: intel ? { ok: intel.ok, sha256: intel.sha256, ageDays: intel.ageDays } : null, endOfLife: eolCount }, text };
}

async function licenceRows(ctx: Ctx): Promise<{ rows: LicenceRow[]; errors: string[] }> {
  const { scan } = await packages(ctx);
  const file = path.resolve(ctx.target, String(ctx.flags.policy ?? path.join('.archsutra', 'licences.json')));
  let policyText: string | undefined;
  try {
    policyText = await fs.readFile(file, 'utf8');
  } catch {
    if (ctx.flags.policy !== undefined) throw new UsageError(`Cannot read the licence policy ${file}`);
  }
  const parsed = policyText === undefined ? { policy: {}, errors: [] } : parsePolicy(policyText);
  return { rows: evaluateLicences(scan.pkgs, parsed.policy), errors: parsed.errors };
}

export async function licensesCommand(ctx: Ctx): Promise<Result> {
  const { rows, errors } = await licenceRows(ctx);
  const lines = rows.map((r) => `${r.verdict.padEnd(8)} ${r.klass.padEnd(17)} ${r.licence.padEnd(24).slice(0, 24)} ${r.pkg.name}@${r.pkg.version}${r.reason ? ` (exception: ${r.reason})` : ''}`);
  const denied = rows.filter((r) => r.verdict === 'deny').length;
  const text = [...(lines.length ? lines : ['No dependency with licence data found. Only npm and composer lockfiles carry licences.']), ...errors.map((e) => `policy: ${e}`), `${rows.length} package(s), ${denied} denied.`].join('\n');
  return { code: denied ? FINDINGS : OK, data: { rows: rows.map((r) => ({ name: r.pkg.name, version: r.pkg.version, ecosystem: r.pkg.ecosystem, licence: r.licence, class: r.klass, verdict: r.verdict })), errors }, text };
}

export async function noticeCommand(ctx: Ctx): Promise<Result> {
  const { rows } = await licenceRows(ctx);
  const body = renderNotice(path.basename(ctx.target) || 'project', rows);
  if (ctx.flags.output === undefined) return { code: OK, data: { notice: body }, text: body.trimEnd() };
  const outDir = path.resolve(ctx.target, String(ctx.flags.output));
  await ctx.save(ctx.target, outDir, [{ path: 'NOTICE', content: body }]);
  return { code: OK, data: { file: path.join(outDir, 'NOTICE'), packages: rows.length }, text: `${ctx.dry ? 'Would write' : 'Wrote'} ${path.join(outDir, 'NOTICE')} (${rows.length} packages)` };
}

export async function publishCheckCommand(ctx: Ctx): Promise<Result> {
  const corpus = await walk(ctx.target, ctx.limits);
  const res = await runPublishCheck(corpus);
  const lines = res.ok
    ? [`OK: checked ${res.checkedFiles} publishable file(s); no secrets or sensitive files found.`]
    : [`FAIL: ${res.issues.length} issue(s) across ${res.checkedFiles} file(s):`, ...res.issues.map((i) => `  ${i.path}${i.line ? `:${i.line}` : ''} - ${i.reason}`), '', ...res.checklist];
  return { code: res.ok ? OK : FINDINGS, data: res, text: lines.join('\n') };
}

export async function briefCommand(ctx: Ctx): Promise<Result> {
  const corpus = await walk(ctx.target, ctx.limits);
  const intel = await loadIntelFlag(ctx.flags, ctx.now);
  const audit = await runAudit(ctx.target, corpus, { intel, now: ctx.now });
  const prevPath = path.resolve(ctx.target, String(ctx.flags.baseline ?? path.join('.archsutra', 'last-audit.json')));
  let prev: Finding[] = [];
  try {
    const raw = JSON.parse(await fs.readFile(prevPath, 'utf8')) as { findings?: Finding[] } | Finding[];
    prev = Array.isArray(raw) ? raw : raw.findings ?? [];
  } catch {
    prev = [];
  }
  const digest = buildBrief(audit.findings, prev, ctx.now);
  if (!ctx.dry) await recordTrend(ctx.target, audit.findings, digest);
  const md = renderBriefMarkdown(digest);
  return { code: OK, data: digest, text: md.trimEnd() };
}

export async function vexCommand(ctx: Ctx): Promise<Result> {
  const { corpus, scan } = await packages(ctx);
  const intel = await loadIntelFlag(ctx.flags, ctx.now);
  const matched = intel?.ok && intel.bundle ? matchPackages(scan.pkgs, intel.bundle).matches : [];
  const hints = await importHints(corpus, matched);
  const doc = buildOpenVex(path.basename(ctx.target) || 'project', matched, hints, ctx.now);
  const body = `${JSON.stringify(doc, null, 2)}\n`;
  if (ctx.flags.output === undefined) return { code: OK, data: doc, text: body.trimEnd() };
  const outDir = path.resolve(ctx.target, String(ctx.flags.output));
  await ctx.save(ctx.target, outDir, [{ path: 'vex.openvex.json', content: body }]);
  return { code: OK, data: { file: path.join(outDir, 'vex.openvex.json'), statements: doc.statements.length }, text: `${ctx.dry ? 'Would write' : 'Wrote'} ${path.join(outDir, 'vex.openvex.json')} (${doc.statements.length} statements)` };
}

export async function askCommand(ctx: Ctx): Promise<Result> {
  const question = ctx.pos.join(' ').trim();
  if (!question) throw new UsageError('Use: archsutra ask "<question>" [--target <dir>] [--intel <bundle>]');
  const root = ctx.flags.target ? path.resolve(String(ctx.flags.target)) : path.resolve('.');
  const corpus = await walk(root, ctx.limits);
  const intel = await loadIntelFlag(ctx.flags, ctx.now);
  const audit = await runAudit(root, corpus, { intel, now: ctx.now });
  const scan = await collectPackages(corpus);
  const stack = await inventory(corpus);
  const ans = answerQuestion(question, { findings: audit.findings, pkgs: scan.pkgs, stack });
  const lines = [
    ans.summary,
    ...ans.matchedFindings.map((f) => `  [${f.severity}] ${f.rule} ${f.title}${f.path ? ` (${f.path})` : ''}`),
    ...ans.matchedPackages.map((p) => `  pkg: ${p.ecosystem} ${p.name}@${p.version}${p.licence ? ` (${p.licence})` : ''}`),
    ...ans.matchedStack.map((s) => `  stack: ${s.product} ${s.version} (${s.path})`),
  ];
  return { code: OK, data: ans, text: lines.join('\n') };
}
