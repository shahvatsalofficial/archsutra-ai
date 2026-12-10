// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah

import { readLines } from './fsutil.js';
import { TEST_PATH } from './heuristics.js';
import type { Draft } from './rules-extra.js';
import type { Corpus, Evidence, Severity } from './types.js';
import type { LoadResult } from './intel-bundle.js';
import { SUPPORTED_FILES, dedupe, parseDependencyFile, type Pkg, type ParseResult } from './intel-lockfiles.js';
import { matchPackages, type Match } from './intel-match.js';

export interface DependencyScan {
  pkgs: Pkg[];
  unresolved: ParseResult['unresolved'];
  failed: string[];
}

/** Read every supported lockfile and manifest in the corpus. */
export async function collectPackages(corpus: Corpus): Promise<DependencyScan> {
  const pkgs: Pkg[] = [];
  const unresolved: ParseResult['unresolved'] = [];
  const failed: string[] = [];
  for (const f of corpus.files) {
    if (!SUPPORTED_FILES.some((s) => s.pattern.test(f.rel)) || /(^|\/)node_modules\//.test(f.rel) || TEST_PATH.test(f.rel)) continue;
    const lines = await readLines(f);
    if (!lines) {
      failed.push(`Could not read ${f.rel}`);
      continue;
    }
    const res = parseDependencyFile(f.rel, lines.join('\n'));
    pkgs.push(...res.pkgs);
    unresolved.push(...res.unresolved);
  }
  return { pkgs: dedupe(pkgs), unresolved, failed };
}

/** Popular package names. A name one edit away from one of these, and not on the list, is worth a look. */
const POPULAR: Record<string, string[]> = {
  npm: ['lodash', 'react', 'express', 'axios', 'chalk', 'commander', 'moment', 'request', 'debug', 'async', 'uuid', 'webpack', 'typescript', 'eslint', 'prettier', 'jquery', 'bluebird', 'underscore', 'dotenv', 'cors', 'mongoose', 'mocha', 'jest', 'react-dom', 'vue', 'angular', 'next', 'nuxt', 'rxjs', 'tslib', 'yargs', 'minimist', 'semver', 'glob', 'rimraf', 'mkdirp', 'colors', 'inquirer', 'socket.io', 'passport', 'bcrypt', 'jsonwebtoken', 'body-parser', 'cheerio', 'puppeteer', 'electron', 'redux', 'classnames', 'prop-types', 'core-js', 'babel-core', 'cross-env', 'nodemon', 'lodash.merge', 'event-stream', 'left-pad', 'node-fetch', 'ws', 'pg', 'mysql', 'redis', 'sequelize', 'knex', 'handlebars', 'ejs', 'pug', 'mime', 'ms', 'qs', 'tar', 'zod', 'ajv', 'joi', 'yaml', 'marked', 'date-fns', 'dayjs', 'sharp', 'vite', 'rollup', 'esbuild', 'tailwindcss', 'postcss', 'autoprefixer', 'sass', 'less', 'stylelint'],
  PyPI: ['requests', 'numpy', 'pandas', 'django', 'flask', 'urllib3', 'boto3', 'pytest', 'setuptools', 'six', 'pyyaml', 'jinja2', 'cryptography', 'scipy', 'pillow', 'sqlalchemy', 'click', 'certifi', 'idna', 'chardet', 'colorama', 'tensorflow', 'matplotlib', 'beautifulsoup4', 'selenium', 'scrapy', 'fastapi', 'uvicorn', 'pydantic', 'httpx', 'aiohttp', 'celery', 'redis', 'psycopg2', 'pymongo', 'paramiko', 'lxml', 'tqdm', 'rich', 'typer', 'black', 'flake8', 'mypy', 'openai', 'torch', 'transformers'],
};

function distanceOne(a: string, b: string): boolean {
  if (Math.abs(a.length - b.length) > 1 || a === b) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  if (a.length === b.length) return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
  const [long, short] = a.length > b.length ? [a, b] : [b, a];
  return long.slice(i + 1) === short.slice(i);
}

export function typosquatOf(pkg: Pkg): string | undefined {
  const list = POPULAR[pkg.ecosystem];
  if (!list || pkg.name.length < 5 || list.includes(pkg.name.toLowerCase())) return undefined;
  const name = pkg.name.toLowerCase();
  return list.find((p) => p.length >= 5 && distanceOne(name, p));
}

const ev = (pkg: Pkg, excerpt: string): Evidence => ({ path: pkg.file, startLine: pkg.line, endLine: pkg.line, kind: 'observed', excerpt });

/** Checks that need no feed: lockfile integrity, git dependencies, install scripts, near-miss names. */
export function hygieneDrafts(pkgs: readonly Pkg[]): Draft[] {
  const integrity: Evidence[] = [];
  const scripts: Evidence[] = [];
  const typo: Evidence[] = [];
  for (const p of pkgs) {
    const r = p.resolved ?? '';
    if (/^http:\/\//i.test(r)) integrity.push(ev(p, `${p.name}@${p.version} is fetched over http:// (${r.slice(0, 80)})`));
    else if (/^(?:git\+|git:|github:|ssh:)/i.test(r) || /^https?:\/\/(?:codeload\.)?github\.com\//i.test(r)) integrity.push(ev(p, `${p.name}@${p.version} comes from a git or tarball URL, not a registry`));
    else if (p.ecosystem === 'npm' && r && p.integrity === false) integrity.push(ev(p, `${p.name}@${p.version} has no integrity hash in the lockfile`));
    if (p.installScript) scripts.push(ev(p, `${p.name}@${p.version} runs an install script`));
    const near = p.direct === false ? undefined : typosquatOf(p);
    if (near) typo.push(ev(p, `${p.name} is one edit away from the popular package ${near}`));
  }
  const out: Draft[] = [];
  if (integrity.length) {
    out.push({
      rule: 'AS-SUP-004', title: 'Dependency fetched without integrity or from a non-registry source', category: 'supply-chain', severity: 'medium', confidence: 'high',
      evidence: integrity,
      impact: 'A tampered or moved download can enter the build, because nothing checks the bytes.',
      whyItMatters: 'Hash-pinned registry downloads are the basis of reproducible, tamper-evident installs.',
      fix: 'Regenerate the lockfile from the registry so every entry has an integrity hash and an https URL. Pin git dependencies to a full commit SHA or publish them to a registry.',
      verification: 'Delete node_modules, run the frozen install (`npm ci`), and confirm no integrity warning.',
      acceptanceCriteria: 'Every locked package has an integrity hash and an https registry URL, or a documented exception.',
      effort: 'S', ownerType: 'application developer',
      caveats: 'Private registries and vendored forks are legitimate. A registry host change is not checked yet.',
      references: ['https://docs.npmjs.com/cli/v10/configuring-npm/package-lock-json#integrity'],
    });
  }
  if (scripts.length) {
    out.push({
      rule: 'AS-SUP-005', title: 'Dependencies run install scripts', category: 'supply-chain', severity: 'info', confidence: 'high',
      evidence: scripts,
      impact: 'An install script runs code on the machine of every developer and CI job at install time.',
      whyItMatters: 'Install scripts are the usual delivery path for malicious packages.',
      fix: 'Install with `--ignore-scripts` in CI and allow scripts only for packages you have reviewed.',
      verification: 'CI installs with scripts disabled and the build still passes.',
      acceptanceCriteria: 'Each package that needs an install script is reviewed and listed.',
      effort: 'S', ownerType: 'application developer',
      caveats: 'Many legitimate packages (native builds) need an install script. This is a review list, not a defect.',
      references: ['https://docs.npmjs.com/cli/v10/using-npm/scripts#life-cycle-scripts'],
    });
  }
  if (typo.length) {
    out.push({
      rule: 'AS-SUP-006', title: 'Dependency name is one edit away from a popular package', category: 'supply-chain', severity: 'low', confidence: 'low',
      evidence: typo,
      impact: 'A misspelled name can install a look-alike package that steals secrets.',
      whyItMatters: 'Typosquatting is a common way to reach developer machines.',
      fix: 'Check the name against the intended package on the registry; compare publisher and download counts.',
      verification: 'Each flagged name is confirmed on the registry page.',
      acceptanceCriteria: 'Every flagged dependency is confirmed or replaced.',
      effort: 'S', ownerType: 'application developer',
      caveats: 'Heuristic. Many real packages have names near a popular one. The popular-name list is short.',
      references: [],
    });
  }
  return out;
}

const SEV: Severity[] = ['info', 'low', 'medium', 'high', 'critical'];
const up = (s: Severity, by: number): Severity => SEV[Math.min(SEV.length - 1, SEV.indexOf(s) + by)];

export function matchSeverity(m: Match): Severity {
  if (m.advisory.malicious) return 'critical';
  let sev: Severity = m.advisory.severity ?? 'medium';
  if (m.kev) sev = SEV.indexOf(sev) < SEV.indexOf('high') ? 'high' : sev;
  else if ((m.epss ?? 0) >= 0.5) sev = up(sev, 1);
  return sev;
}

type Reach = 'imported' | 'not-seen' | 'unknown';

/** Which matched packages the code imports by name. A hint for triage, not a reachability proof. */
export async function importHints(corpus: Corpus, matches: readonly Match[]): Promise<Map<string, Reach>> {
  const wanted = new Set(matches.filter((m) => m.pkg.ecosystem === 'npm' || m.pkg.ecosystem === 'PyPI').map((m) => `${m.pkg.ecosystem}:${m.pkg.ecosystem === 'PyPI' ? m.pkg.name.toLowerCase().replace(/[-_.]+/g, '-') : m.pkg.name}`));
  const seen = new Set<string>();
  if (wanted.size) {
    for (const f of corpus.files) {
      const js = /\.(?:[cm]?[jt]sx?|vue|svelte)$/.test(f.rel);
      const py = f.rel.endsWith('.py');
      if ((!js && !py) || TEST_PATH.test(f.rel) || /(^|\/)node_modules\//.test(f.rel)) continue;
      for (const line of (await readLines(f)) ?? []) {
        if (line.length > 2000) continue;
        if (js) {
          for (const m of line.matchAll(/(?:from|import|require\()\s*['"]([^'"./][^'"]*)['"]/g)) {
            const parts = m[1].split('/');
            seen.add(`npm:${m[1].startsWith('@') ? parts.slice(0, 2).join('/') : parts[0]}`);
          }
        } else {
          const m = /^\s*(?:from|import)\s+([A-Za-z_][\w]*)/.exec(line);
          if (m) seen.add(`PyPI:${m[1].toLowerCase().replace(/_/g, '-')}`);
        }
      }
    }
  }
  const out = new Map<string, Reach>();
  for (const m of matches) {
    const k = `${m.pkg.ecosystem}:${m.pkg.ecosystem === 'PyPI' ? m.pkg.name.toLowerCase().replace(/[-_.]+/g, '-') : m.pkg.name}`;
    out.set(m.pkg.purl, !wanted.has(k) ? 'unknown' : seen.has(k) ? 'imported' : m.pkg.ecosystem === 'PyPI' ? 'unknown' : 'not-seen');
  }
  return out;
}

function matchEvidence(m: Match, reach: Reach | undefined): Evidence {
  const tags = [m.kev ? 'KEV' : '', m.epss !== undefined ? `EPSS ${m.epss.toFixed(2)}` : '', m.pkg.direct === false ? 'transitive' : m.pkg.direct ? 'direct' : ''].filter(Boolean).join(', ');
  const fix = m.fixed ? `fixed in ${m.fixed}` : 'no fixed version in the bundle';
  return {
    path: m.pkg.file, startLine: m.pkg.line, endLine: m.pkg.line, kind: 'observed',
    excerpt: `${m.pkg.name}@${m.pkg.version}: ${m.advisory.id}${m.advisory.summary ? ` ${m.advisory.summary.slice(0, 80)}` : ''} (${fix}${tags ? `; ${tags}` : ''}${reach ? `; ${reach}` : ''})`,
  };
}

function bundleNotice(bundle: LoadResult): Draft | undefined {
  const lines = [...bundle.errors, ...bundle.warnings];
  if (!lines.length) return undefined;
  return {
    rule: 'AS-INT-003', title: 'Intel bundle unusable, unsigned or out of date', category: 'supply-chain', severity: 'info', confidence: 'high',
    evidence: lines.map((e) => ({ path: '.', kind: 'observed' as const, excerpt: e })),
    impact: bundle.ok ? 'Results may miss recent advisories or rest on a bundle of unknown origin.' : 'Dependencies were not checked against advisories. "No findings" does not mean "no known issues".',
    whyItMatters: 'A missing, tampered or expired bundle must never look like a clean scan.',
    fix: 'Fetch or build a fresh bundle (`archsutra intel-sync`), sign it, then verify it with `archsutra intel-verify`.',
    verification: '`archsutra intel-verify <bundle> --key <public.pem>` exits 0.',
    acceptanceCriteria: 'The audit runs with a verified bundle no older than the limit.',
    effort: 'S', ownerType: 'security', caveats: 'Offline use is supported: copy a verified bundle into the machine.', references: [],
  };
}

/** Findings that need a bundle: known advisories, malicious packages, freshness, versions that could not be compared. */
export async function intelDrafts(corpus: Corpus, scan: DependencyScan, bundle: LoadResult): Promise<Draft[]> {
  const drafts: Draft[] = [];
  const notice = bundleNotice(bundle);
  if (notice) drafts.push(notice);
  if (!bundle.ok || !bundle.bundle) return drafts;
  const { matches, unknown, checked } = matchPackages(scan.pkgs, bundle.bundle);
  const hints = await importHints(corpus, matches);
  const mal = matches.filter((m) => m.advisory.malicious);
  const vul = matches.filter((m) => !m.advisory.malicious);
  const worst = (list: Match[]): Severity => list.map(matchSeverity).sort((a, b) => SEV.indexOf(b) - SEV.indexOf(a))[0] ?? 'low';
  if (vul.length) {
    drafts.push({
      rule: 'AS-INT-001', title: 'Dependency has a known vulnerability', category: 'supply-chain', severity: worst(vul), confidence: 'high',
      evidence: vul.map((m) => matchEvidence(m, hints.get(m.pkg.purl))),
      impact: 'A published advisory affects a version you have locked. Exploit details are public.',
      whyItMatters: 'Fix first: advisories on the CISA KEV list or with a high EPSS score are being exploited or are likely to be.',
      fix: 'Upgrade each package to the fixed version shown, then regenerate the lockfile. For a transitive package, upgrade the direct parent or add an override.',
      verification: 'Re-run `archsutra audit --intel <bundle>`; the advisory no longer appears.',
      acceptanceCriteria: 'No advisory applies to a locked version, or each remaining one has a recorded reason.',
      effort: 'M', ownerType: 'application developer',
      caveats: `Matched ${checked} package version(s) against bundle ${bundle.sha256?.slice(0, 12) ?? ''} (${bundle.ageDays} days old). Advisories lag attacks. The import hint is by package name only and is not proof that vulnerable code is reachable.`,
      references: ['https://osv.dev/'],
    });
  }
  if (mal.length) {
    drafts.push({
      rule: 'AS-INT-002', title: 'Dependency is a known malicious package', category: 'supply-chain', severity: 'critical', confidence: 'high',
      evidence: mal.map((m) => matchEvidence(m, hints.get(m.pkg.purl))),
      impact: 'The package or version is listed as malware. Installing it may already have run attacker code and exposed secrets.',
      whyItMatters: 'Malicious packages execute on install and on import.',
      fix: 'Remove the package, rotate every secret that was present on machines or CI jobs that installed it, and rebuild from a clean lockfile.',
      verification: 'The package is gone from every lockfile and the registry cache; secrets are rotated.',
      acceptanceCriteria: 'No malicious package in any lockfile; incident recorded.',
      effort: 'L', ownerType: 'security',
      caveats: 'Records come from the OpenSSF malicious-packages feed. A record can cover only some versions.',
      references: ['https://github.com/ossf/malicious-packages'],
    });
  }
  const gaps = [...unknown.map((p) => ({ path: p.file, startLine: p.line, kind: 'unknown' as const, excerpt: `${p.name}: version "${p.version}" cannot be compared` })), ...scan.unresolved.map((u) => ({ path: u.file, startLine: u.line, kind: 'unknown' as const, excerpt: `${u.name}: ${u.spec} is not an exact version` }))];
  if (gaps.length) {
    drafts.push({
      rule: 'AS-INT-004', title: 'Dependencies that could not be matched against advisories', category: 'supply-chain', severity: 'info', confidence: 'high',
      evidence: gaps.slice(0, 200),
      impact: 'These packages were not checked. They are unknown, not clean.',
      whyItMatters: 'A range such as `>=1.0` resolves to a different version on every install.',
      fix: 'Pin exact versions (a lockfile or `==` pins) so each package can be checked.',
      verification: 'Re-run the audit; the list shrinks to zero.',
      acceptanceCriteria: 'Every dependency has an exact locked version.',
      effort: 'S', ownerType: 'application developer', caveats: 'List capped at 200 rows.', references: [],
    });
  }
  return drafts;
}
