#!/usr/bin/env node
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { HOSTS, detectHosts, doctor, install, packageRoot, planInstall, uninstall } from './adapters.js';
import { ALL_CLASSIFICATION, runAudit } from './audit.js';
import { buildBugReport } from './bug-report.js';
import { exists, walk, type WalkOptions } from './fsutil.js';
import { pathToFileURL } from 'node:url';
import { UsageError, mark, writeReports, type ReportFile } from './write.js';
import { isExpired, readSuppressions } from './suppress.js';
import { buildMap } from './map.js';
import { markdownTitle, renderAuditHtml, renderCurrentStateHtml, renderMarkdownHtml, renderOverviewHtml, type HtmlOpts } from './html.js';
import { CATALOG, catalogById } from './catalog.js';
import { installOfflineGuard } from './offline.js';
import { assertEd25519Private, buildStatement, signBytes, statementBytes, verifyEnvelope, type ReportEnvelope } from './sign.js';
import { findingsJson, registerJson, renderAuditReport, renderCurrentState, renderOverview, renderSarif } from './report.js';
import { diffFindings, renderDrift } from './drift.js';
import { serveMcp } from './mcp.js';
import { renderCost, renderDesign, renderModernize, renderReview, renderThreatModel } from './scaffold.js';
import type { Finding, Severity } from './types.js';
import { verifyProject } from './verify.js';
import { askCommand, briefCommand, intelSync, intelVerify, inventoryCommand, licensesCommand, loadIntelFlag, noticeCommand, publishCheckCommand, sbomCommand, vexCommand, type Ctx as IntelCtx, type Result as IntelResult } from './intel-cmd.js';
import { EPIC_COMMANDS, runEpic } from './epic-cmd.js';
import { changedFiles, filterFindings } from './gitref.js';
import { lspFrame } from './lsp.js';
import { takeCacheNote } from './scan-cache.js';

const EXIT = { ok: 0, findings: 1, usage: 2, needsModel: 3, verifyFailed: 4, error: 5, incomplete: 6 } as const;

const HELP = `ArchSutra AI - Design. Audit. Evolve.

Usage: archsutra <command> [path] [options]

Deterministic commands (no AI, no network, read-only unless noted):
  init [path]        detect project + hosts, propose an install plan
  doctor [path]      check Node, hosts, installed files, conflicts
  map [path]         reverse-engineer modules, dependencies, cycles
  audit [path]       evidence-linked findings + scorecard
  review [path]      same evidence as audit, written as a review starter
  design [path]      design starter from the module map; decisions stay unknown
  threat-model [path] STRIDE starter from security findings; the rest stays unknown
  modernize [path]   one slice per finding; target architecture stays unknown
  cost [path]        states that cost is not assessed
  drift              diff two findings.json files, or a project against --baseline
  compare            same diff as drift, for two ArchSutra snapshots
  baseline <create|update> [path]  record today's findings in .archsutra/baseline.json
  suppressions [path] list suppressions and show which have expired
  verify [path]      validate skills, agents, links, diagrams, findings.json
  export [path]      write every report as Markdown and HTML (use --output)
  html <file.md>     write a readable HTML page next to a Markdown report
  mcp                MCP server on stdio (tools: audit, map, drift); limited to --root
  install            install skills/agents into a project (--host, --target)
  uninstall          remove files ArchSutra installed (--host, --target)
  hosts              list adapters and their support level
  rules list|show|test  print the rule catalog, one rule, or check ids against the handbook
  bug-report [dir]   write a local redacted bug-report bundle you can inspect before attaching (--output)
  sign <file>        write an Ed25519 DSSE envelope next to a file (--key <private.pem>)
  verify-report <file>  check that envelope (--key <public.pem>)
  intel-verify <bundle>  check an intel bundle: signature, hash, age, replay (--key, --max-age, --min-sequence)
  intel-status <bundle>  print what an intel bundle holds; never fails on trust
  intel-sync [path]  build an intel bundle from OSV, CISA KEV, EPSS, endoflife.date. Opens a socket to those hosts
  sbom [path]        CycloneDX 1.6 or SPDX 2.3 from lockfiles (--sbom-format cyclonedx|spdx)
  inventory [path]   runtimes, databases, base images, frameworks and their end-of-life (--intel, --ics)
  licenses [path]    licence classes and policy verdicts (--policy <file>)
  notice [path]      THIRD_PARTY_NOTICES text from lockfile licences
  publish-check [path]  check publishable files for secrets and sensitive files
  brief [path]       new/resolved findings since last run and trend log (.archsutra/history.jsonl)
  vex [path]         OpenVEX 0.2.0 statements from intel matches (--intel)
  ask <question>     query local findings, packages, and stack offline (--target, --intel)
  config [path]      check .archsutra/config.json (layers, boundaries, aliases, literal rules)
  import-rules [path]  copy dependency-cruiser, import-linter, and ArchUnit rules (no code is run)
  paths [path]       inferred paths from entry modules toward datastore modules
  readiness [path]   reliability, performance, scalability, data integrity, cost from static hints
  comment [path]     markdown for a pull-request comment (nothing is posted)
  living [path]      C4-style notes, data-flow text, ADR drafts, entrypoints
  compliance [path]  map findings to control ids, including what a static scan cannot show
  fix [path]         unified diff for USER root, plus a handoff prompt (--apply)
  hotspots [path]    churn and single-author files from local git history
  portfolio [path]   merge findings.json files under a directory, offline
  arch-diff [path]   module diff against a saved map json (--baseline)
  trackers [path]    write offline issue payloads (--output)
  plugin <list|add>  local signed rule packs only (no network registry)
  serve [path]       read-only files on 127.0.0.1 (--port)
  explain [path]     injection-safe prompt; --ollama is loopback http only
  demo               audit the bundled clean-service fixture
  completions <shell> bash, zsh, or powershell
  skills-eval        check skill files; does not launch an IDE
  study [path]       CSV for child folders on this machine (not a public crawl)
  lsp                one-document language server on stdio

Semantic judgment (options, STRIDE completion, spend) stays marked unknown.
Run the matching skill in your IDE to fill those sections. No model API is called.

Options:
  --json             machine-readable output
  --format <md|html> stdout format for audit and map when not writing files (default md)
  --dry-run          show what would change; write nothing
  --output <dir>     directory for audit, map, export, and the starter commands
  --baseline <file>  findings.json to diff against (drift, compare, audit --fail-on-new, baseline)
  --host <id>        claude | cursor | codex | copilot | gemini
  --target <dir>     project to install into (default .)
  --force            overwrite modified or foreign files (backups kept)
  --fail-on <sev>    audit, review, and drift exit 1 at or above this severity
  --strict           audit and review exit 6 when nothing was scanned or the scan was cut short
  --fail-on-new      audit: exit 1 only for locations that are not in the baseline (at --fail-on or above)
  --no-score         leave the scorecard out
  --history          also look for secrets in local git history
  --history-limit <n> commits read by --history (default 1000)
  --include <globs>  scan only matching paths (comma separated)
  --exclude <globs>  skip matching paths; .archsutraignore works too
  --respect-gitignore skip what git ignores
  --max-files <n>    scan limit (default 5000)
  --max-bytes <n>    total bytes limit (default 125829120)
  --time-budget <s>  walk time limit in seconds (default 15)
  --root <dir>       mcp: only paths inside this directory (default: current directory)
  --offline          refuse a later socket, DNS lookup, or fetch (diagrams are always inline SVG)
  --plain            linear text for screen readers (no extra decoration)
  --lang <code>      banner language: en, hi, gu, es, de, ja
  --changed-since <ref>  keep findings whose files differ from this git ref
  --ollama <url>     explain: http://127.0.0.1 only, path /api/generate
  --port <n>         serve: TCP port on 127.0.0.1 (default 4173)
  --cache            reuse the audit when file hashes and the tool version match
  --apply            fix: write the USER root diff
  --progress         print the file count while walking
  --sign <file>      audit and export: Ed25519-sign findings.json (private PEM). Needs --output
  --key <file>       PEM key for sign (private) or verify-report (public)
  --verbose          extra detail
  --version, --help

Exit codes: 0 ok, 1 findings at or above --fail-on (also doctor/install problems),
2 usage error, 4 verify failed, 5 internal error, 6 incomplete scan (--strict).
`;

interface Args {
  cmd?: string;
  pos: string[];
  flags: Record<string, string | boolean>;
}

function parse(argv: string[]): Args {
  const flags: Args['flags'] = {};
  const pos: string[] = [];
  const withValue = ['output', 'host', 'target', 'fail-on', 'format', 'baseline', 'root', 'max-files', 'max-bytes', 'time-budget', 'include', 'exclude', 'history-limit', 'sign', 'key', 'intel', 'intel-key', 'max-age', 'min-sequence', 'max-advisories', 'sbom-format', 'policy', 'lang', 'changed-since', 'ollama', 'port'];
  const switches = ['json', 'dry-run', 'force', 'verbose', 'version', 'help', 'strict', 'fail-on-new', 'no-score', 'history', 'respect-gitignore', 'offline', 'ics', 'plain', 'cache', 'apply', 'progress'];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-h') flags.help = true;
    else if (a === '-v') flags.version = true;
    else if (a.startsWith('-') && a.length > 1) {
      const eq = a.indexOf('=');
      const key = a.slice(2, eq < 0 ? undefined : eq);
      if (a.startsWith('--') && withValue.includes(key)) {
        const value = eq < 0 ? argv[++i] : a.slice(eq + 1);
        if (!value || (eq < 0 && value.startsWith('--'))) throw new UsageError(`--${key} needs a value.`);
        flags[key] = value;
      } else if (a.startsWith('--') && switches.includes(key) && eq < 0) flags[key] = true;
      else {
        const near = [...withValue, ...switches].map((k) => ({ k, d: distance(key, k) })).sort((x, y) => x.d - y.d)[0];
        throw new UsageError(`Unknown option "${a}".${near.d <= 3 ? ` Did you mean --${near.k}?` : ''} See archsutra --help.`);
      }
    } else pos.push(a);
  }
  return { cmd: pos.shift(), pos, flags };
}

/** Levenshtein distance, for "did you mean". */
function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1] + 1, row[j] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}

function limitsFrom(flags: Args['flags']): WalkOptions {
  const num = (key: string, scale = 1): number | undefined => {
    if (flags[key] === undefined) return undefined;
    const n = Number(flags[key]);
    if (!Number.isFinite(n) || n <= 0) throw new UsageError(`--${key} must be a positive number.`);
    return n * scale;
  };
  const list = (key: string): string[] | undefined => (flags[key] === undefined ? undefined : String(flags[key]).split(',').map((g) => g.trim()).filter(Boolean));
  return { maxFiles: num('max-files'), maxTotalBytes: num('max-bytes'), timeBudgetMs: num('time-budget', 1000), include: list('include'), exclude: list('exclude'), respectGitignore: Boolean(flags['respect-gitignore']) };
}

async function requireDir(dir: string): Promise<void> {
  const st = await fs.stat(dir).catch(() => undefined);
  if (!st?.isDirectory()) throw new UsageError(`Path not found or not a directory: ${dir}`);
}

function strictExit(flags: Args['flags'], res: Awaited<ReturnType<typeof runAudit>>): number | undefined {
  if (!flags.strict) return undefined;
  const c = res.map.coverage;
  if (c.filesScanned > 0 && !c.truncated) return undefined;
  process.stderr.write(c.filesScanned === 0 ? 'Incomplete: 0 files scanned.\n' : 'Incomplete: scan stopped at a limit (raise --max-files, --max-bytes or --time-budget).\n');
  return EXIT.incomplete;
}

function out(json: boolean, data: unknown, text: string): void {
  process.stdout.write(json ? `${JSON.stringify(data, null, 2)}\n` : `${text}\n`);
}

function insideProject(target: string, outputFlag: string, force = false): string {
  const outDir = path.resolve(target, outputFlag);
  const rel = path.relative(target, outDir);
  if (rel.startsWith('..') || path.isAbsolute(rel)) throw new UsageError('--output must stay inside the project directory.');
  if (!rel && !force) throw new UsageError('--output is the project root. Choose a sub-directory, or add --force.');
  return outDir;
}

function reportBundle(res: Awaited<ReturnType<typeof runAudit>>, html: HtmlOpts = {}): ReportFile[] {
  const files: ReportFile[] = [
    { path: 'overview.md', content: renderOverview(res) },
    { path: 'index.html', content: renderOverviewHtml(res, html) },
    { path: 'current-state.md', content: renderCurrentState(res.map) },
    { path: 'current-state.html', content: renderCurrentStateHtml(res.map, html) },
    { path: 'audit-report.md', content: renderAuditReport(res) },
    { path: 'audit-report.html', content: renderAuditHtml(res, html) },
    { path: 'findings.json', content: JSON.stringify(findingsJson(res), null, 2) },
    { path: 'findings.sarif', content: JSON.stringify(renderSarif(res), null, 2) },
  ];
  const marked = mark(files);
  marked.push({ path: 'architecture-register.json', content: JSON.stringify(registerJson(marked), null, 2) });
  return marked;
}

function repoCommit(): Promise<string | null> {
  return new Promise((resolve) => {
    execFile('git', ['rev-parse', 'HEAD'], { timeout: 2000 }, (err, stdout) => {
      resolve(err ? null : stdout.trim() || null);
    });
  });
}

async function attachSignature(files: ReportFile[], pem: string): Promise<ReportFile[]> {
  const findings = files.find((f) => f.path === 'findings.json');
  if (!findings) throw new UsageError('findings.json missing; nothing to sign.');
  const pkg = JSON.parse(await fs.readFile(path.join(packageRoot(), 'package.json'), 'utf8')) as { version: string };
  const artifacts = files.filter((f) => f.path !== 'architecture-register.json').map((f) => ({
    path: f.path,
    sha256: createHash('sha256').update(f.content).digest('hex'),
  }));
  const statement = buildStatement({
    toolVersion: pkg.version,
    rules: CATALOG.map((rule) => ({ id: rule.id, title: rule.title })),
    repoCommit: await repoCommit(),
    generatedAt: new Date().toISOString(),
    artifacts,
  });
  const envelope = signBytes(statementBytes(statement), pem);
  const body = files.filter((f) => f.path !== 'architecture-register.json');
  body.push({ path: 'findings.json.dsse.json', content: `${JSON.stringify(envelope, null, 2)}\n` });
  body.push({ path: 'architecture-register.json', content: JSON.stringify(registerJson(body), null, 2) });
  return body;
}

async function readSignKey(flags: Args['flags'], cmd: string | undefined): Promise<string | undefined> {
  if (flags.sign === undefined) return undefined;
  if (cmd !== 'audit' && cmd !== 'export' && cmd !== 'intel-sync') throw new UsageError('--sign works with audit, export and intel-sync.');
  const keyFile = path.resolve(String(flags.sign));
  let pem: string;
  try {
    pem = await fs.readFile(keyFile, 'utf8');
  } catch {
    throw new UsageError(`Cannot read signing key ${keyFile}`);
  }
  assertEd25519Private(pem);
  return pem;
}

function wroteLine(dry: boolean, outDir: string, files: ReportFile[], hint: string): string {
  const index = files.find((f) => f.path === 'index.html');
  return `${dry ? 'Would write' : 'Wrote'} ${files.length} files to ${outDir}\n${files.map((f) => `  ${f.path}`).join('\n')}\n${hint}${index && !dry ? `\n${pathToFileURL(path.join(outDir, index.path)).href}` : ''}`;
}

async function readFindings(file: string): Promise<Finding[]> {
  let text: string;
  try {
    text = await fs.readFile(file, 'utf8');
  } catch {
    throw new UsageError(`Cannot read findings file ${path.basename(file)}`);
  }
  let raw: { findings?: Finding[] } | Finding[];
  try {
    raw = JSON.parse(text) as { findings?: Finding[] } | Finding[];
  } catch {
    throw new UsageError(`Findings file ${path.basename(file)} is not valid JSON`);
  }
  const list = Array.isArray(raw) ? raw : raw.findings;
  if (!Array.isArray(list)) throw new UsageError(`Findings file ${path.basename(file)} has no findings array`);
  return list;
}

function severityExit(findings: { severity: Severity }[], th: string | undefined): number | undefined {
  if (!th) return undefined;
  const order: Severity[] = ['critical', 'high', 'medium', 'low', 'info'];
  const i = order.indexOf(th as Severity);
  return findings.some((f) => order.indexOf(f.severity) <= i) ? EXIT.findings : EXIT.ok;
}

async function main(): Promise<number> {
  const args = parse(process.argv.slice(2));
  if (args.flags.offline || process.env.ARCHSUTRA_OFFLINE === '1') installOfflineGuard();
  if (args.flags.plain || process.env.NO_COLOR) process.env.ARCHSUTRA_PLAIN = '1';
  const json = Boolean(args.flags.json);
  const LANGS: Record<string, string> = {
    en: 'ArchSutra AI. Offline architecture audit with file:line proof.',
    hi: 'ArchSutra AI. Offline architecture audit. File aur line ke saath proof.',
    gu: 'ArchSutra AI. Offline architecture audit. File ane line sathe proof.',
    es: 'ArchSutra AI. Auditoria de arquitectura offline con prueba file:line.',
    de: 'ArchSutra AI. Offline-Architekturpruefung mit file:line-Beweis.',
    ja: 'ArchSutra AI. Offline architecture audit. file:line no proof.',
  };
  if (args.flags.lang) {
    const code = String(args.flags.lang);
    const line = LANGS[code];
    if (!line) throw new UsageError(`AS-E002: unknown --lang "${code}". Use en, hi, gu, es, de, or ja.`);
    if (!json) process.stderr.write(`${line}\n`);
  }
  const dry = Boolean(args.flags['dry-run']);
  const verbose = Boolean(args.flags.verbose);

  if (args.flags.version || args.cmd === 'version') {
    const pkg = JSON.parse(await fs.readFile(path.join(packageRoot(), 'package.json'), 'utf8')) as { version: string };
    out(json, { version: pkg.version }, pkg.version);
    return EXIT.ok;
  }
  if (!args.cmd || args.flags.help || args.cmd === 'help') {
    process.stdout.write(HELP);
    return args.cmd || args.flags.help ? EXIT.ok : EXIT.usage;
  }
  const target = path.resolve(args.cmd === 'plugin' || args.cmd === 'completions' ? '.' : (args.pos[0] ?? '.'));
  const force = Boolean(args.flags.force);
  const limits = limitsFrom(args.flags);
  const th = args.flags['fail-on'] as string | undefined;
  if (th && !['critical', 'high', 'medium', 'low', 'info'].includes(th)) throw new UsageError(`Invalid --fail-on "${th}" (critical, high, medium, low, info).`);
  if (['init', 'doctor', 'map', 'audit', 'verify', 'export', 'review', 'design', 'threat-model', 'modernize', 'cost', 'suppressions', 'sbom', 'inventory', 'licenses', 'notice', 'intel-sync', 'publish-check', 'brief', 'vex', 'config', 'paths', 'readiness', 'comment', 'living', 'compliance', 'fix', 'hotspots', 'portfolio', 'arch-diff', 'trackers', 'plugin', 'serve', 'explain', 'study', 'import-rules'].includes(args.cmd) || (['drift', 'compare'].includes(args.cmd) && args.flags.baseline)) await requireDir(target);
  const historyLimit = args.flags['history-limit'] === undefined ? undefined : Number(args.flags['history-limit']);
  if (historyLimit !== undefined && !(Number.isInteger(historyLimit) && historyLimit > 0)) throw new UsageError('--history-limit must be a positive whole number.');
  if (args.flags['fail-on-new'] && args.cmd !== 'audit') throw new UsageError('--fail-on-new works with audit. For two snapshots use drift --fail-on.');
  const pageOpts: HtmlOpts = { offline: Boolean(args.flags.offline) };
  const signPem = await readSignKey(args.flags, args.cmd);
  if (signPem && args.cmd === 'audit' && !('output' in args.flags)) throw new UsageError('--sign needs --output so the signature can sit next to findings.json.');
  const scan = async (dir: string) => {
    const corpus = await walk(dir, { ...limits, onProgress: args.flags.progress ? (n) => { if (n % 200 === 0) process.stderr.write(`scanned ${n} files\n`); } : undefined });
    let res = await runAudit(dir, corpus, { history: Boolean(args.flags.history), historyLimit, noScore: Boolean(args.flags['no-score']), intel: await loadIntelFlag(args.flags), useCache: Boolean(args.flags.cache) });
    const cacheNote = takeCacheNote();
    if (cacheNote === 'hit' && !json) process.stderr.write('cache hit\n');
    if (typeof args.flags['changed-since'] === 'string') {
      const files = await changedFiles(dir, args.flags['changed-since']);
      res = { ...res, findings: filterFindings(res.findings, files) };
    }
    return res;
  };
  const baselineOf = (dir: string) => path.resolve(String(args.flags.baseline ?? path.join(dir, '.archsutra', 'baseline.json')));
  const save = (root: string, outDir: string, files: ReportFile[]) =>
    writeReports(outDir, files, { dry, force, backupDir: path.join(root, '.archsutra', 'backup', new Date().toISOString().replace(/[:.]/g, '-')) });

  switch (args.cmd) {
    case 'hosts': {
      out(json, HOSTS, HOSTS.map((h) => `${h.id.padEnd(8)} ${h.support.padEnd(13)} ${h.label} - ${h.notes}`).join('\n'));
      return EXIT.ok;
    }
    case 'init': {
      const detected = await detectHosts(target);
      const plans = [];
      for (const d of detected) plans.push(await planInstall(d.id, target));
      const text = [
        `Project: ${target}`,
        `Hosts detected: ${detected.map((d) => `${d.id} (${d.evidence})`).join(', ') || 'none'}`,
        ...plans.map((p) => `Plan for ${p.host}: ${p.files.filter((f) => f.action === 'create').length} create, ${p.files.filter((f) => f.action === 'update').length} update, ${p.files.filter((f) => f.action === 'conflict').length} conflict`),
        detected.length ? 'Apply with: archsutra install --host <id> --target .' : 'No host detected. Choose one: archsutra install --host claude --target .',
        'Nothing was written.',
      ].join('\n');
      out(json, { target, detected, plans: plans.map((p) => ({ host: p.host, files: p.files.map((f) => ({ rel: f.rel, action: f.action })) })) }, text);
      return EXIT.ok;
    }
    case 'doctor': {
      const res = await doctor(target);
      const text = res.map((r) => `${r.ok ? 'OK  ' : 'FAIL'} ${r.id}: ${r.message}${r.fix ? `\n     fix: ${r.fix}` : ''}`).join('\n');
      out(json, res, text);
      return res.every((r) => r.ok) ? EXIT.ok : EXIT.findings;
    }
    case 'map': {
      const map = await buildMap(target, await walk(target, limits));
      const fmt = String(args.flags.format ?? 'md');
      if (args.flags.format && !['md', 'html'].includes(fmt)) {
        process.stderr.write(`Invalid --format "${fmt}" (use md or html)\n`);
        return EXIT.usage;
      }
      if ('output' in args.flags) {
        const outDir = insideProject(target, String(args.flags.output), force);
        const files = mark([
          { path: 'current-state.md', content: renderCurrentState(map) },
          { path: 'current-state.html', content: renderCurrentStateHtml(map, pageOpts) },
        ]);
        await save(target, outDir, files);
        out(json, { dryRun: dry, outDir, files: files.map((f) => f.path) }, wroteLine(dry, outDir, files, 'Open current-state.html in a browser. current-state.md is the same report in Markdown.'));
        return EXIT.ok;
      }
      out(json, map, fmt === 'html' ? renderCurrentStateHtml(map, pageOpts) : renderCurrentState(map));
      return EXIT.ok;
    }
    case 'audit': {
      const res = await scan(target);
      const fmt = String(args.flags.format ?? 'md');
      if (args.flags.format && !['md', 'html'].includes(fmt)) {
        process.stderr.write(`Invalid --format "${fmt}" (use md or html)\n`);
        return EXIT.usage;
      }
      let gate = severityExit(res.findings, th);
      let fresh: number | undefined;
      if (args.flags['fail-on-new']) {
        const file = baselineOf(target);
        if (!(await exists(file))) throw new UsageError(`No baseline at ${file}. Create one with: archsutra baseline create`);
        const diff = diffFindings(await readFindings(file), res.findings);
        const rows = [...diff.added, ...diff.changed].map((x) => ({ severity: (x.after ?? 'info') as Severity }));
        fresh = rows.length;
        gate = severityExit(rows, th ?? 'info');
      }
      const strict = strictExit(args.flags, res);
      const code = gate === EXIT.findings ? gate : strict ?? EXIT.ok;
      const exitReason = code === EXIT.findings ? (args.flags['fail-on-new'] ? 'new-findings' : 'findings') : code === EXIT.incomplete ? 'incomplete' : 'ok';
      if ('output' in args.flags) {
        const outDir = insideProject(target, String(args.flags.output), force);
        const files = signPem ? await attachSignature(reportBundle(res, pageOpts), signPem) : reportBundle(res, pageOpts);
        await save(target, outDir, files);
        out(json, { dryRun: dry, outDir, files: files.map((f) => f.path), exitReason }, wroteLine(dry, outDir, files, 'Open index.html in a browser. Each report also has a Markdown file beside it.'));
      } else {
        out(json, { ...findingsJson(res), exitReason, ...(fresh === undefined ? {} : { newLocations: fresh }) }, fmt === 'html' ? renderAuditHtml(res, pageOpts) : renderAuditReport(res));
      }
      if (fresh !== undefined && !json) process.stderr.write(`${fresh} location(s) not in the baseline.\n`);
      return code;
    }
    case 'baseline': {
      const action = args.pos[0];
      if (action !== 'create' && action !== 'update') throw new UsageError('Use: archsutra baseline create [path]  or  archsutra baseline update [path]');
      const dir = path.resolve(args.pos[1] ?? '.');
      await requireDir(dir);
      const file = baselineOf(dir);
      if (action === 'create' && !force && (await exists(file))) throw new UsageError(`A baseline already exists at ${file}. Use baseline update.`);
      if (action === 'update' && !(await exists(file))) throw new UsageError(`No baseline at ${file}. Use baseline create.`);
      const res = await scan(dir);
      const count = res.findings.reduce((n, f) => n + f.evidence.length, 0);
      if (!dry) {
        await fs.mkdir(path.dirname(file), { recursive: true });
        await fs.writeFile(file, `${JSON.stringify(findingsJson(res), null, 2)}\n`, 'utf8');
      }
      out(json, { dryRun: dry, file, locations: count }, `${dry ? 'Would write' : 'Wrote'} ${file} (${count} location(s)). Commit it, then gate with: archsutra audit . --fail-on-new`);
      return strictExit(args.flags, res) ?? EXIT.ok;
    }
    case 'suppressions': {
      const rows = (await readSuppressions(target)).map((s) => ({ ...s, expired: isExpired(s) }));
      out(json, rows, rows.length ? rows.map((s) => `${s.expired ? 'EXPIRED' : 'active '} ${s.rule ?? '(any rule)'} ${s.fingerprint ?? s.path ?? '(all locations)'}${s.owner ? ` owner=${s.owner}` : ''}${s.expires ? ` expires=${s.expires}` : ''} - ${s.reason}`).join('\n') : 'No suppressions.');
      return EXIT.ok;
    }
    case 'html': {
      const srcArg = args.pos[0];
      if (!srcArg) {
        process.stderr.write('html requires a Markdown file.\n');
        return EXIT.usage;
      }
      const src = path.resolve(srcArg);
      const md = await fs.readFile(src, 'utf8');
      const dest = args.flags.output ? path.resolve(String(args.flags.output)) : `${src.replace(/\.md$/i, '')}.html`;
      if (path.extname(dest).toLowerCase() !== '.html') {
        process.stderr.write('--output for html must be a .html file.\n');
        return EXIT.usage;
      }
      const title = markdownTitle(md, path.basename(src, path.extname(src)));
      const html = renderMarkdownHtml(md, title, pageOpts);
      await save(path.dirname(src), path.dirname(dest), [{ path: path.basename(dest), content: html }]);
      out(json, { dryRun: dry, source: src, output: dest }, `${dry ? 'Would write' : 'Wrote'} ${dest}\nOpen it in a browser. The Markdown file stays beside it.`);
      return EXIT.ok;
    }
    case 'verify': {
      const checks = await verifyProject(target);
      out(json, checks, checks.map((c) => `${c.ok ? 'PASS' : 'FAIL'} ${c.id}: ${c.message}`).join('\n'));
      return checks.every((c) => c.ok) ? EXIT.ok : EXIT.verifyFailed;
    }
    case 'export': {
      const outDir = insideProject(target, String(args.flags.output ?? 'docs/architecture'), force);
      const res = await scan(target);
      const files = signPem ? await attachSignature(reportBundle(res, pageOpts), signPem) : reportBundle(res, pageOpts);
      await save(target, outDir, files);
      out(json, { dryRun: dry, outDir, files: files.map((f) => f.path) }, wroteLine(dry, outDir, files, 'Open index.html in a browser. Each report also has a Markdown file beside it.'));
      return EXIT.ok;
    }
    case 'install': {
      const host = String(args.flags.host ?? '');
      if (!host) {
        process.stderr.write('install requires --host <id>. See: archsutra hosts\n');
        return EXIT.usage;
      }
      const tgt = path.resolve(String(args.flags.target ?? args.pos[0] ?? '.'));
      const plan = await planInstall(host, tgt);
      const dryRun = dry;
      const res = await install(plan, { dryRun, force: Boolean(args.flags.force) });
      const lines = plan.files.map((f) => `${f.action.padEnd(9)} ${f.rel}${f.reason ? ` (${f.reason})` : ''}`);
      if (plan.agentsMd) lines.push(`${plan.agentsMd.action.padEnd(9)} AGENTS.md (managed block)`);
      if (res.blocked.length) {
        process.stderr.write(`${lines.join('\n')}\nBlocked: ${res.blocked.length} conflicting file(s). Re-run with --force to overwrite (originals are backed up) or --dry-run to inspect.\n`);
        return EXIT.findings;
      }
      out(json, { plan: plan.files.map((f) => ({ rel: f.rel, action: f.action })), ...res, dryRun }, `${dryRun ? 'DRY RUN - nothing written\n' : ''}${lines.join('\n')}${verbose ? `\n${JSON.stringify(res)}` : ''}`);
      return EXIT.ok;
    }
    case 'uninstall': {
      const host = String(args.flags.host ?? '');
      if (!host) {
        process.stderr.write('uninstall requires --host <id>\n');
        return EXIT.usage;
      }
      const tgt = path.resolve(String(args.flags.target ?? args.pos[0] ?? '.'));
      const res = await uninstall(host, tgt, dry);
      out(json, { ...res, dryRun: dry }, `${dry ? 'DRY RUN\n' : ''}removed: ${res.removed.length}\n${res.removed.map((r) => `  - ${r}`).join('\n')}${res.kept.length ? `\nkept (modified by you): \n${res.kept.map((r) => `  - ${r}`).join('\n')}` : ''}`);
      return EXIT.ok;
    }
    case 'mcp': {
      const root = path.resolve(String(args.flags.root ?? '.'));
      await requireDir(root);
      await serveMcp(root);
      return EXIT.ok;
    }
    case 'drift':
    case 'compare': {
      let before: Finding[];
      let after: Finding[];
      if (args.flags.baseline) {
        before = await readFindings(path.resolve(String(args.flags.baseline)));
        after = (await scan(target)).findings;
      } else if (args.pos.length >= 2) {
        before = await readFindings(path.resolve(args.pos[0]));
        after = await readFindings(path.resolve(args.pos[1]));
      } else {
        process.stderr.write(`${args.cmd} needs two findings.json files, or a project path and --baseline <findings.json>.\nSemgrep overlap stays in scripts/compare.mjs. This command does not download rules or clone repositories.\n`);
        return EXIT.usage;
      }
      const report = diffFindings(before, after);
      const title = args.cmd === 'compare' ? 'Findings comparison' : 'Architecture drift';
      const note = args.cmd === 'compare' ? '\nSemgrep overlap is scripts/compare.mjs (needs semgrep on PATH). Not run by this command.\n' : '';
      const md = `${renderDrift(report, title)}${note}`;
      if ('output' in args.flags) {
        const root = args.flags.baseline ? target : process.cwd();
        const outDir = insideProject(root, String(args.flags.output), force);
        const files = mark([
          { path: `${args.cmd}.md`, content: md },
          { path: `${args.cmd}.html`, content: renderMarkdownHtml(md, title, pageOpts) },
        ]);
        await save(root, outDir, files);
      }
      out(json, report, md);
      const added = report.added.map((r) => ({ severity: (r.after ?? 'info') as Severity }));
      return severityExit(added, th) ?? EXIT.ok;
    }
    case 'review':
    case 'design':
    case 'threat-model':
    case 'modernize':
    case 'cost': {
      const res = await scan(target);
      const md = args.cmd === 'review' ? renderReview(res)
        : args.cmd === 'design' ? renderDesign(res)
          : args.cmd === 'threat-model' ? renderThreatModel(res)
            : args.cmd === 'modernize' ? renderModernize(res)
              : renderCost(res);
      if ('output' in args.flags) {
        const outDir = insideProject(target, String(args.flags.output), force);
        const files = mark([
          { path: `${args.cmd}.md`, content: md },
          { path: `${args.cmd}.html`, content: renderMarkdownHtml(md, args.cmd, pageOpts) },
        ]);
        await save(target, outDir, files);
        out(json, { dryRun: dry, command: args.cmd }, wroteLine(dry, outDir, files, 'Unknown sections stay unknown. The IDE skill fills those.'));
      } else {
        out(json, { command: args.cmd, markdown: md }, md);
      }
      if (args.cmd === 'review') {
        const gate = severityExit(res.findings, th);
        if (gate === EXIT.findings) return gate;
        return strictExit(args.flags, res) ?? EXIT.ok;
      }
      return EXIT.ok;
    }
    case 'rules': {
      const sub = args.pos[0] ?? 'list';
      if (sub === 'list') {
        const text = CATALOG.map((r) => `${r.id.padEnd(12)} ${r.severity.padEnd(10)} ${r.confidence.padEnd(8)} ${r.category.padEnd(22)} ${r.title}`).join('\n');
        out(json, CATALOG, text);
        return EXIT.ok;
      }
      if (sub === 'show') {
        const id = args.pos[1];
        if (!id) throw new UsageError('Use: archsutra rules show <id>');
        const rule = catalogById(id);
        if (!rule) throw new UsageError(`Unknown rule "${id}". See: archsutra rules list`);
        const cls = ALL_CLASSIFICATION[rule.id];
        const text = [
          `${rule.id}`,
          `Title: ${rule.title}`,
          `Severity: ${rule.severity}`,
          `Confidence: ${rule.confidence}`,
          `Category: ${rule.category}`,
          `CWE: ${cls?.[0] ?? '(none)'}`,
          `OWASP: ${cls?.[1] ?? '(none)'}`,
          `ASVS: ${rule.asvs ?? '(none)'}`,
          `Maturity: ${rule.maturity ?? 'stable'}`,
          `Since: ${rule.since ?? '0.1.0'}`,
          `Bad: ${rule.badExample ?? '(none)'}`,
          `Good: ${rule.goodExample ?? '(none)'}`,
          `False positives: ${rule.falsePositives ?? '(none)'}`,
        ].join('\n');
        out(json, { ...rule, cwe: cls?.[0] ?? null, owasp: cls?.[1] ?? null }, text);
        return EXIT.ok;
      }
      if (sub === 'test') {
        const handbook = path.join(packageRoot(), 'docs', 'handbook', '12-rule-catalog.md');
        let text: string;
        try {
          text = await fs.readFile(handbook, 'utf8');
        } catch {
          throw new UsageError(`Rule catalog not found at ${handbook}`);
        }
        const documented = new Set([...text.matchAll(/^\| (AS-[A-Z]+-\d{3}) \|/gm)].map((m) => m[1]));
        const shipped = CATALOG.map((r) => r.id);
        const missing = shipped.filter((id) => !documented.has(id));
        const extra = [...documented].filter((id) => !shipped.includes(id));
        if (missing.length || extra.length) {
          process.stderr.write(`rules test failed. missing from handbook: ${missing.join(', ') || 'none'}. handbook ids not in catalog: ${extra.join(', ') || 'none'}.\n`);
          return EXIT.verifyFailed;
        }
        out(json, { ok: true, rules: shipped.length }, `${shipped.length} catalog ids match docs/handbook/12-rule-catalog.md`);
        return EXIT.ok;
      }
      throw new UsageError('Use: archsutra rules list | show <id> | test');
    }
    case 'bug-report': {
      const root = path.resolve('.');
      const dest = 'output' in args.flags
        ? insideProject(root, String(args.flags.output), force)
        : path.resolve(args.pos[0] ?? 'archsutra-bug-report');
      if (dry) {
        out(json, { dryRun: true, outDir: dest }, `Would write bug-report bundle to ${dest}`);
        return EXIT.ok;
      }
      const res = await buildBugReport({ outDir: dest, argv: process.argv.slice(2) });
      out(json, { outDir: dest, files: res.files }, res.summary);
      return EXIT.ok;
    }
    case 'sign': {
      const file = args.pos[0];
      const keyPath = args.flags.key;
      if (!file || typeof keyPath !== 'string') throw new UsageError('Use: archsutra sign <file> --key <private.pem>');
      const abs = path.resolve(file);
      let pem: string;
      let bytes: Buffer;
      try {
        pem = await fs.readFile(path.resolve(keyPath), 'utf8');
      } catch {
        throw new UsageError(`Cannot read signing key ${keyPath}`);
      }
      try {
        bytes = await fs.readFile(abs);
      } catch {
        throw new UsageError(`Cannot read ${abs}`);
      }
      const envelope = signBytes(bytes, pem);
      const dest = args.flags.output ? path.resolve(String(args.flags.output)) : `${abs}.dsse.json`;
      if (!dest.toLowerCase().endsWith('.json')) throw new UsageError('--output for sign must be a .json file.');
      await save(path.dirname(abs), path.dirname(dest), [{ path: path.basename(dest), content: `${JSON.stringify(envelope, null, 2)}\n` }]);
      out(json, { dryRun: dry, output: dest }, `${dry ? 'Would write' : 'Wrote'} ${dest}`);
      return EXIT.ok;
    }
    case 'intel-verify':
    case 'intel-status':
    case 'intel-sync':
    case 'sbom':
    case 'inventory':
    case 'licenses':
    case 'notice':
    case 'publish-check':
    case 'brief':
    case 'vex':
    case 'ask': {
      const pkgJson = JSON.parse(await fs.readFile(path.join(packageRoot(), 'package.json'), 'utf8')) as { version: string };
      const ctx: IntelCtx = { flags: args.flags, pos: args.pos, target, limits, dry, toolVersion: pkgJson.version, now: new Date(), save, log: (line) => process.stderr.write(`${line}\n`) };
      const run: Record<string, () => Promise<IntelResult>> = {
        'intel-verify': () => intelVerify(ctx, false),
        'intel-status': () => intelVerify(ctx, true),
        'intel-sync': () => intelSync(ctx),
        sbom: () => sbomCommand(ctx),
        inventory: () => inventoryCommand(ctx),
        licenses: () => licensesCommand(ctx),
        notice: () => noticeCommand(ctx),
        'publish-check': () => publishCheckCommand(ctx),
        brief: () => briefCommand(ctx),
        vex: () => vexCommand(ctx),
        ask: () => askCommand(ctx),
      };
      const res = await run[args.cmd]();
      out(json, res.data, res.text);
      return res.code;
    }
    case 'verify-report': {
      const file = args.pos[0];
      const keyPath = args.flags.key;
      if (!file || typeof keyPath !== 'string') throw new UsageError('Use: archsutra verify-report <file.dsse.json> --key <public.pem>');
      let pem: string;
      let raw: string;
      try {
        pem = await fs.readFile(path.resolve(keyPath), 'utf8');
      } catch {
        throw new UsageError(`Cannot read verify key ${keyPath}`);
      }
      try {
        raw = await fs.readFile(path.resolve(file), 'utf8');
      } catch {
        throw new UsageError(`Cannot read ${file}`);
      }
      let envelope: ReportEnvelope;
      try {
        envelope = JSON.parse(raw) as ReportEnvelope;
      } catch {
        throw new UsageError(`${file} is not a JSON DSSE envelope.`);
      }
      const result = verifyEnvelope(envelope, pem);
      const digest = createHash('sha256').update(result.payload).digest('hex');
      if (!result.ok) {
        process.stderr.write(`signature mismatch for ${path.resolve(file)}\n`);
        return EXIT.verifyFailed;
      }
      let statement: Record<string, unknown> | undefined;
      try {
        const parsed = JSON.parse(result.payload.toString('utf8')) as Record<string, unknown>;
        if (parsed.tool === 'archsutra-ai') statement = parsed;
      } catch {
        statement = undefined;
      }
      const text = statement
        ? `ok ${digest}\nrule-set ${statement.ruleSetSha256}\nintel-bundle ${statement.intelBundle} ${statement.intelBundleSha256}\ntool ${statement.toolVersion}`
        : `ok ${digest}`;
      out(json, { ok: true, sha256: digest, payloadType: envelope.payloadType, ...(statement ? { statement } : {}) }, text);
      return EXIT.ok;
    }
    case 'lsp': {
      const chunks: Buffer[] = [];
      for await (const chunk of process.stdin) chunks.push(chunk as Buffer);
      const frame = lspFrame(Buffer.concat(chunks).toString('utf8'));
      if (frame) process.stdout.write(frame);
      return EXIT.ok;
    }
    default: {
      if ((EPIC_COMMANDS as readonly string[]).includes(args.cmd)) {
        const epic = await runEpic(args.cmd, args.pos, args.flags, target, dry, force);
        out(json, epic.data, epic.text);
        return epic.code;
      }
      const known = [...HELP.matchAll(/^  ([a-z][a-z-]+)\s/gm)].map((m) => m[1]);
      const near = known.map((name) => ({ name, d: distance(args.cmd ?? '', name) })).sort((a, b) => a.d - b.d)[0];
      process.stderr.write(`Unknown command "${args.cmd ?? ''}".${near && near.d <= 3 ? ` Did you mean ${near.name}?` : ''}\n${HELP}`);
      return EXIT.usage;
    }
  }
}

main().then(
  (code) => {
    process.exitCode = code;
  },
  async (e: Error) => {
    const tagged = /^AS-E\d{3}/.exec(e.message)?.[0];
    const code = tagged ?? (e instanceof UsageError ? 'AS-E001' : 'AS-E005');
    if (process.argv.includes('--json')) process.stderr.write(`${JSON.stringify({ error: e.message, code })}\n`);
    else process.stderr.write(`archsutra: ${e.message}\n`);
    if (e instanceof UsageError) {
      process.exitCode = EXIT.usage;
      return;
    }
    if (process.argv.includes('--verbose')) process.stderr.write(`${e.stack}\n`);
    if (!(await exists(process.cwd()))) process.stderr.write('Working directory no longer exists.\n');
    process.exitCode = EXIT.error;
  },
);
