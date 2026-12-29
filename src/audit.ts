import path from 'node:path';
import { readLines, walk } from './fsutil.js';
import { buildMap, readJson } from './map.js';
import { applySuppressions, loadSuppressions } from './suppress.js';
import { fingerprints } from './drift.js';
import { DEV_TOOLING_PATH, TEST_PATH, commentMask, isDataLike, isMinified, isVendoredPath, looksThirdParty } from './heuristics.js';
import { detectSecrets, excerpt, looksLikeRealKey } from './redact.js';
import { scanHistory } from './history.js';
import { CLASSIFICATION, EXTRA_RULES, SQL_BLOCK, SQL_OPENER, type Draft, type LineRule } from './rules-extra.js';
import type { AuditResult, Corpus, Evidence, Finding, ScoreEntry, Severity, SourceFile } from './types.js';
import { CICD_CLASSIFICATION, CICD_RULE_IDS, cicdDrafts, isCicdFile, scanCicd } from './pack-cicd.js';
import { CLOUD_CLASSIFICATION, CLOUD_RULE_IDS, cloudDrafts, isCloudFile, scanCloud } from './pack-cloud.js';
import { DB_CLASSIFICATION, DB_RULE_IDS, dbDrafts, isDbFile, scanDb } from './pack-db.js';
import { parseAllowlist, scanSecretsV2, secretV2Drafts } from './pack-secrets-v2.js';
import { collectPackages, hygieneDrafts, intelDrafts } from './intel-analyze.js';
import type { LoadResult } from './intel-bundle.js';
import { eolDrafts, evaluateEol, inventory } from './intel-inventory.js';
import { evaluateLicences, licenceDrafts, parsePolicy } from './intel-licence.js';
import { loadConfig } from './config.js';
import { UNIQUE_CLASSIFICATION, uniqueDrafts } from './pack-unique.js';
import { readinessEntries } from './readiness.js';
import { readScanCache, writeScanCache } from './scan-cache.js';

const INTEL_CLASSIFICATION: Record<string, [string, string]> = {
  'AS-INT-001': ['CWE-1395', 'A06:2021'], 'AS-INT-002': ['CWE-506', 'A08:2021'], 'AS-SUP-004': ['CWE-494', 'A08:2021'],
  'AS-SUP-005': ['CWE-829', 'A08:2021'], 'AS-SUP-006': ['CWE-1357', 'A06:2021'], 'AS-EOL-001': ['CWE-1104', 'A06:2021'],
  'AS-LIC-001': ['CWE-1357', 'A06:2021'],
};
export const ALL_CLASSIFICATION: Record<string, [string, string]> = { ...CLASSIFICATION, ...CICD_CLASSIFICATION, ...DB_CLASSIFICATION, ...CLOUD_CLASSIFICATION, ...INTEL_CLASSIFICATION, ...UNIQUE_CLASSIFICATION, 'AS-SEC-018': ['CWE-798', 'A07:2021'] };


const CODE_EXT = new Set([
  '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.py', '.java', '.kt', '.cs', '.go', '.rs', '.php', '.rb', '.swift', '.dart',
]);
const DOC_EXT = new Set(['.md', '.txt', '.rst', '.adoc', '.html', '.htm', '.ipynb']);
const OWASP = 'https://owasp.org/Top10/';

function ev(f: SourceFile, line: number, text: string, kind: Evidence['kind'] = 'observed'): Evidence {
  return { path: f.rel, startLine: line, endLine: line, kind, excerpt: excerpt(text) };
}

const LINE_RULES: LineRule[] = [
  {
    rule: 'AS-SEC-004',
    // `.eval(` is usually an ordinary method (model.eval(), redis.eval); only the global one runs code.
    re: /(?<![.\w`])(?<!def )eval\s*\(|\b(?:window|globalThis)\.eval\s*\(|(?<!`)new\s+Function\s*\(|child_process[^\n]*\bexec(?:Sync)?\s*\(\s*[`"'][^`"']*(?:\$\{|["']\s*\+)|\bos\.system\s*\(|subprocess\.[a-z_]+\([^)]*shell\s*=\s*True/,
    codeOnly: true,
    skipTests: true,
    make: (hits) => ({
      rule: 'AS-SEC-004', title: 'Dynamic code or shell execution', category: 'security', severity: 'high', confidence: 'medium',
      evidence: hits,
      impact: 'If any input reaches these calls, an attacker can execute arbitrary code or commands.',
      whyItMatters: 'Injection (OWASP A03) frequently starts at eval/exec style sinks.',
      fix: 'Replace with a safe API (argument arrays, parsers, allowlists). Never build commands or code from strings that include external input.',
      verification: 'Trace data flow into each call; add a unit test with hostile input.',
      acceptanceCriteria: 'No eval/Function/shell-string execution remains, or each remaining use is documented with a proven constant input.',
      effort: 'M', ownerType: 'application developer',
      caveats: 'Pattern match only. The call may only receive constants; confirm by data-flow review.',
      references: [OWASP],
    }),
  },
  {
    rule: 'AS-SEC-005',
    also: (t) => /\b(select|insert|update|delete|create|drop|alter)\b/i.test(t) && /\b(from|into|set|table|where|values|index)\b/i.test(t),
    re: /\b(?:query|execute|executemany|executescript|raw|prepare)\s*\(\s*(?:[fF]"[^"\n]*\{|[fF]'[^'\n]*\{|`[^`]*\$\{|["'][^"']*["']\s*\+)|(?:SELECT\s[^;\n]{0,80}\sFROM|INSERT\s+INTO|UPDATE\s+\w+\s+SET|DELETE\s+FROM)\b[^;\n]{0,100}(?:\$\{|["']\s*\+\s*\w|%s["']?\s*%\s*\w|\{\w+\}["']\s*\.format)/,
    codeOnly: true,
    skipTests: true,
    make: (hits) => ({
      rule: 'AS-SEC-005', title: 'SQL built by string concatenation or interpolation', category: 'security', severity: 'high', confidence: 'medium',
      evidence: hits,
      impact: 'Possible SQL injection and unpredictable query plans.',
      whyItMatters: 'Parameterized queries are the primary defence against injection (OWASP A03).',
      fix: 'Use parameterized queries or the ORM query builder. Allowlist any dynamic identifiers.',
      verification: 'Search for the pattern again; add an injection test (e.g. a quote character in input).',
      acceptanceCriteria: 'All queries with external input use bind parameters.',
      effort: 'M', ownerType: 'application developer',
      caveats: 'Heuristic. Interpolated values may be constants or already validated.',
      references: [OWASP, 'https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html'],
    }),
  },
  {
    rule: 'AS-SEC-007',
    re: /\b(?:pickle|cPickle|marshal|dill)\.loads?\s*\(|\byaml\.(?:unsafe_load|full_load)\s*\(|\byaml\.load\s*\((?![^\n]*Safe)/,
    exts: new Set(['.py']),
    skipTests: true,
    make: (hits) => ({
      rule: 'AS-SEC-007', title: 'Unsafe deserialization', category: 'security', severity: 'high', confidence: 'medium',
      evidence: hits,
      impact: 'Loading attacker-controlled data this way can execute arbitrary code.',
      whyItMatters: 'Software and data integrity failures (OWASP A08, CWE-502).',
      fix: 'Use JSON or yaml.safe_load. Load pickled data only from sources you sign and verify.',
      verification: 'Trace where the loaded bytes come from.',
      acceptanceCriteria: 'No unsafe loader reads data that crosses a trust boundary.',
      effort: 'M', ownerType: 'application developer',
      caveats: 'Pattern match only. The data may be trusted and local.',
      references: ['https://cwe.mitre.org/data/definitions/502.html'],
    }),
  },
  {
    rule: 'AS-SEC-008',
    re: /\bhashlib\.(?:md5|sha1)\s*\((?![^\n]*usedforsecurity\s*=\s*False)|\bcreateHash\s*\(\s*["'](?:md5|sha1)["']/,
    codeOnly: true,
    skipTests: true,
    make: (hits) => ({
      rule: 'AS-SEC-008', title: 'Weak hash algorithm (MD5 or SHA-1)', category: 'security', severity: 'medium', confidence: 'low',
      evidence: hits,
      impact: 'If used for passwords, signatures or tokens, values can be forged or recovered.',
      whyItMatters: 'Cryptographic failures (OWASP A02, CWE-327).',
      fix: 'Use SHA-256 or better; for passwords use scrypt, bcrypt or Argon2.',
      verification: 'Confirm what the hash protects.',
      acceptanceCriteria: 'No MD5 or SHA-1 protects a security decision.',
      effort: 'S', ownerType: 'application developer',
      caveats: 'Often a harmless checksum or cache key. Confirm the purpose.',
      references: ['https://cwe.mitre.org/data/definitions/327.html'],
    }),
  },
  {
    rule: 'AS-SEC-006',
    re: /rejectUnauthorized\s*:\s*false|verify\s*=\s*False|InsecureSkipVerify\s*:\s*true|NODE_TLS_REJECT_UNAUTHORIZED\s*=\s*['"]?0/,
    codeOnly: true,
    skipTests: true,
    also: (t) => !/\b(jwt|decode|signature)\b/i.test(t), // verify=False on a JWT is signature checking, not TLS
    make: (hits) => ({
      rule: 'AS-SEC-006', title: 'TLS certificate verification disabled', category: 'security', severity: 'high', confidence: 'high',
      evidence: hits,
      impact: 'Connections can be intercepted by a man-in-the-middle.',
      whyItMatters: 'Disabled verification removes the authenticity guarantee of TLS.',
      fix: 'Enable verification. For private CAs, trust the CA bundle explicitly instead of disabling checks.',
      verification: 'Connect to a host with an invalid cert and confirm the call fails.',
      acceptanceCriteria: 'No production code path disables certificate verification.',
      effort: 'S', ownerType: 'application developer',
      caveats: 'May be limited to a local dev profile; confirm it cannot reach production.',
      references: ['https://owasp.org/Top10/A02_2021-Cryptographic_Failures/'],
    }),
  },
  {
    rule: 'AS-IAC-001',
    re: /cidr_blocks\s*=\s*\[\s*"0\.0\.0\.0\/0"|privileged:\s*true|allowPrivilegeEscalation:\s*true|hostNetwork:\s*true/,
    exts: new Set(['.tf', '.hcl', '.yaml', '.yml']),
    skipTests: true,
    make: (hits) => ({
      rule: 'AS-IAC-001', title: 'Over-permissive infrastructure configuration', category: 'infrastructure', severity: 'medium', confidence: 'medium',
      evidence: hits,
      impact: 'Wide network exposure or container escape paths.',
      whyItMatters: 'Least privilege limits blast radius when a workload is compromised.',
      fix: 'Restrict CIDRs to required sources; drop privileged mode and unneeded capabilities.',
      verification: 'Run an IaC policy check (e.g. tfsec, checkov, kube-linter) and review the plan.',
      acceptanceCriteria: 'No 0.0.0.0/0 ingress on sensitive ports and no privileged containers without a documented exception.',
      effort: 'M', ownerType: 'platform / SRE',
      caveats: 'Public load balancers legitimately accept 0.0.0.0/0 on 80/443.',
      references: ['https://owasp.org/Top10/A05_2021-Security_Misconfiguration/'],
    }),
  },
];

const ALL_LINE_RULES = [...LINE_RULES, ...EXTRA_RULES];

/** Copies of the line-rule expressions, so a test can run them without moving lastIndex on the live ones. */
export function lineRuleSources(): { id: string; source: string; flags: string }[] {
  const out: { id: string; source: string; flags: string }[] = [];
  for (const rule of ALL_LINE_RULES) {
    out.push({ id: rule.rule, source: rule.re.source, flags: rule.re.flags });
    if (rule.near) out.push({ id: `${rule.rule}-near`, source: rule.near.source, flags: rule.near.flags });
  }
  return out;
}

export function credentialPatternSources(): { id: string; source: string; flags: string }[] {
  return Object.entries(CREDENTIAL_FILES).map(([id, re]) => ({ id, source: re.source, flags: re.flags }));
}

/** Files whose whole purpose is to hold a credential, and the line shape that shows one is filled in. */
const CREDENTIAL_FILES: Record<string, RegExp> = {
  '.npmrc': /_(?:authToken|auth|password)\s*=\s*(?!\$)\S{8,}/,
  '.pypirc': /^\s*password\s*[:=]\s*(?!\$)\S{6,}/,
  '.netrc': /\bpassword\s+(?!\$)\S{6,}/,
  '.git-credentials': /\bhttps?:\/\/[^:@\s]+:[^@\s]+@/,
};

export interface AuditOptions {
  /** Also look for secrets in local git history. */
  history?: boolean;
  historyLimit?: number;
  noScore?: boolean;
  /** A bundle read from disk. Without it the audit makes no advisory or end-of-life claim. */
  intel?: LoadResult;
  /** Reference time for end-of-life maths. Tests pin it. */
  now?: Date;
  /** Reuse a same-version result when every file hash matches. */
  useCache?: boolean;
}

const LAYERS = [
  { layer: 0, re: /(^|\/)(controllers?|routes?|handlers?|api|views?|pages|ui|web)(\/|$)/i },
  { layer: 1, re: /(^|\/)(services?|usecases?|application|domain)(\/|$)/i },
  { layer: 2, re: /(^|\/)(repositor(?:y|ies)|dao|db|database|models?|persistence|infra(?:structure)?)(\/|$)/i },
];

/** 0.0.0.0/0 on ports 80 or 443 is how a public web listener is meant to be configured. */
function publicWebPort(lines: string[], i: number): boolean {
  if (!/cidr_blocks/.test(lines[i])) return false;
  const win = lines.slice(Math.max(0, i - 6), i + 3).join('\n');
  const ports = [...win.matchAll(/\b(?:from_port|to_port)\s*=\s*(\d+)/g)].map((m) => m[1]);
  return ports.length > 0 && ports.every((p) => p === '80' || p === '443');
}

const isWebPort = (p: string): boolean => p === '80' || p === '443';
const SENSITIVE_PORT = /^(?:22|23|445|1433|1521|2375|2376|3306|3389|5432|5900|6379|9200|11211|27017)$/;

/**
 * Detect publicly exposed non-web ports in Kubernetes Service and Ingress manifests.
 * Public 80/443 web listeners are allowed; exposing non-web ports (e.g. 22) triggers AS-IAC-001.
 */
function scanK8sPublicExposure(lines: string[], mask: boolean[]): number[] {
  const hits: number[] = [];
  const docStarts = [0];
  for (let i = 0; i < lines.length; i++) {
    // commentMask treats leading `--` as a SQL comment even in YAML, so check `---` directly.
    if (/^---\s*(?:#.*)?$/.test(lines[i])) docStarts.push(i + 1);
  }
  docStarts.push(lines.length + 1);

  for (let d = 0; d < docStarts.length - 1; d++) {
    const start = docStarts[d];
    const end = Math.min(lines.length, docStarts[d + 1] - 1);
    const entries: { idx: number; raw: string; trimmed: string }[] = [];
    for (let i = start; i < end; i++) {
      if (mask[i] || lines[i].length > 2000) continue;
      const clean = lines[i].replace(/\s+#.*$/, '');
      const trimmed = clean.trim();
      if (trimmed) entries.push({ idx: i, raw: clean, trimmed });
    }
    if (!entries.length) continue;

    let kind: 'Service' | 'Ingress' | null = null;
    let hasK8sShape = false;
    for (const e of entries) {
      const km = /^kind:\s*['"]?(Service|Ingress)['"]?\s*$/.exec(e.trimmed);
      if (km) kind = km[1] as 'Service' | 'Ingress';
      if (/^(?:apiVersion|spec):/.test(e.trimmed)) hasK8sShape = true;
    }
    if (!kind || !hasK8sShape) continue;

    if (kind === 'Service') {
      let serviceType = '';
      let typeLineIdx = -1;
      let hasSourceRanges = false;
      let inSourceRanges = false;
      let sourceRangesIndent = 0;
      let wildcardCidrLine = -1;
      const ports: { port: string; idx: number }[] = [];

      for (const e of entries) {
        const indent = e.raw.length - e.raw.trimStart().length;
        if (inSourceRanges && indent <= sourceRangesIndent && !e.trimmed.startsWith('-')) {
          inSourceRanges = false;
        }
        const tm = /^type:\s*['"]?(LoadBalancer|NodePort|ClusterIP|ExternalName)['"]?\s*$/.exec(e.trimmed);
        if (tm) {
          serviceType = tm[1];
          typeLineIdx = e.idx;
        }
        if (/^loadBalancerSourceRanges:\s*(.*)$/.test(e.trimmed)) {
          hasSourceRanges = true;
          inSourceRanges = true;
          sourceRangesIndent = indent;
          if (/(?:0\.0\.0\.0\/0|::\/0)/.test(e.trimmed) && wildcardCidrLine < 0) wildcardCidrLine = e.idx;
        } else if (inSourceRanges && /(?:0\.0\.0\.0\/0|::\/0)/.test(e.trimmed) && wildcardCidrLine < 0) {
          wildcardCidrLine = e.idx;
        }
        const pm = /(?:^-\s*|^|[\s{,])port:\s*(\d+)\b/.exec(e.trimmed);
        if (pm) ports.push({ port: pm[1], idx: e.idx });
      }

      const webOnly = ports.length > 0 && ports.every((p) => isWebPort(p.port));
      if (wildcardCidrLine >= 0) {
        if (!webOnly) hits.push(ports.find((p) => !isWebPort(p.port))?.idx ?? wildcardCidrLine);
      } else if ((serviceType === 'LoadBalancer' || serviceType === 'NodePort') && !hasSourceRanges) {
        if (!webOnly && ports.length > 0) hits.push(ports.find((p) => !isWebPort(p.port))?.idx ?? typeLineIdx);
      }
    } else {
      let cidrRestricted = false;
      const ports: { port: string; idx: number }[] = [];
      for (const e of entries) {
        const wm = /(?:whitelist-source-range|inbound-cidrs)\s*:\s*(.+)$/.exec(e.trimmed);
        if (wm && !/(?:0\.0\.0\.0\/0|::\/0)/.test(wm[1])) cidrRestricted = true;
        const pm = /\b(?:number|servicePort):\s*(\d+)\b|(?:^-\s*|^|[\s{,])port:\s*(\d+)\b/.exec(e.trimmed);
        if (pm) ports.push({ port: pm[1] ?? pm[2], idx: e.idx });
      }
      // An Ingress serves only 80/443 to the public; a backend port such as 8080 is internal. Flag admin and data ports only.
      const bad = ports.find((p) => SENSITIVE_PORT.test(p.port));
      if (!cidrRestricted && bad) hits.push(bad.idx);
    }
  }
  return hits;
}

/** Shell command assembled from a string with interpolation or concatenation (only when the file uses child_process). */
const SHELL_EXEC = /\b(?:exec|execSync)\s*\(\s*[`"'][^`"']*(?:\$\{|["']\s*\+)/;

export function extraScanSources(): { id: string; source: string; flags: string }[] {
  return [
    { id: 'sql-opener', source: SQL_OPENER.source, flags: SQL_OPENER.flags },
    { id: 'sql-block', source: SQL_BLOCK.source, flags: SQL_BLOCK.flags },
    { id: 'sql-keywords', source: String.raw`\b(select|insert|update|delete)\b[\s\S]*\b(from|into|set|where|values)\b`, flags: 'i' },
    { id: 'shell-exec', source: SHELL_EXEC.source, flags: SHELL_EXEC.flags },
    { id: 'llm-call', source: String.raw`\b(?:openai|anthropic|chat\.completions|messages\.create|generateContent|ChatCompletion)\b`, flags: 'i' },
  ];
}

function layerOf(p: string): number {
  for (const l of LAYERS) if (l.re.test(p)) return l.layer;
  return -1;
}

/** A private-key header only counts when base64 key material follows, not when it is a pattern or doc string. */
export async function runAudit(root: string, corpusIn?: Corpus, opts: AuditOptions = {}): Promise<AuditResult> {
  const corpus = corpusIn ?? (await walk(root));
  if (opts.useCache) {
    const cached = await readScanCache(root, corpus);
    if (cached) return cached;
  }
  const loaded = await loadConfig(root);
  const map = await buildMap(root, corpus);
  const drafts: Draft[] = [];
  const failedChecks: string[] = [];
  const byRule = new Map<string, Evidence[]>();
  const push = (rule: string, e: Evidence): void => {
    const arr = byRule.get(rule) ?? [];
    arr.push(e);
    byRule.set(rule, arr);
  };

  const names = new Set(corpus.files.map((f) => f.rel));
  const hasFile = (re: RegExp): boolean => corpus.files.some((f) => re.test(f.rel));

  // ---- Line-based scans -------------------------------------------------
  const llmFiles: { f: SourceFile; line: number; text: string }[] = [];
  const dangerFiles = new Set<string>();
  for (const f of corpus.files) {
    const lines = await readLines(f);
    if (!lines) continue;
    const isCode = CODE_EXT.has(f.ext);
    const isTest = TEST_PATH.test(f.rel);
    const isDoc = DOC_EXT.has(f.ext);
    const vendored = isVendoredPath(f.rel) || isMinified(lines) || looksThirdParty(lines);
    const mask = commentMask(lines, f.ext);
    const usesShell = isCode && lines.some((l) => /child_process|shelljs|execa/.test(l));
    if (isCode && lines.length > 1000 && !isTest && !vendored && !isDataLike(lines)) push('AS-ARC-003', { path: f.rel, startLine: 1, endLine: lines.length, kind: 'observed', excerpt: `${lines.length} lines` });

    const credential = CREDENTIAL_FILES[path.posix.basename(f.rel)];
    if (isCicdFile(f.rel) && !isTest && !vendored && !DEV_TOOLING_PATH.test(f.rel)) {
      const dir = path.posix.dirname(f.rel);
      const ignore = /(?:^|\/)Dockerfile(?:\.[\w.-]+)?$|\.dockerfile$/i.test(f.rel) ? corpus.files.find((x) => x.rel === (dir === '.' ? '.dockerignore' : `${dir}/.dockerignore`)) : undefined;
      for (const h of scanCicd(f.rel, lines, { dockerignore: ignore ? ((await readLines(ignore)) ?? undefined) : undefined })) {
        push(h.rule, { path: f.rel, startLine: h.line, endLine: h.line, kind: 'observed', excerpt: excerpt(h.excerpt, 120) });
      }
    }
    if (isDbFile(f.rel) && !isTest && !vendored && !DEV_TOOLING_PATH.test(f.rel)) {
      for (const h of scanDb(f.rel, lines)) push(h.rule, { path: f.rel, startLine: h.line, endLine: h.line, kind: 'observed', excerpt: excerpt(h.excerpt, 120) });
    }
    if (isCloudFile(f.rel) && !isTest && !vendored && !DEV_TOOLING_PATH.test(f.rel)) {
      for (const h of scanCloud(f.rel, lines)) push(h.rule, { path: f.rel, startLine: h.line, endLine: h.line, kind: 'observed', excerpt: excerpt(h.excerpt, 120) });
    }
    if (!isTest && !isDoc && !vendored) {
      const allowFile = corpus.files.find((x) => x.rel === '.archsutra/secret-allowlist.json');
      const allow = allowFile ? parseAllowlist(((await readLines(allowFile)) ?? []).join('\n')) : [];
      for (const h of scanSecretsV2(f.rel, lines, allow, opts.now ?? new Date())) {
        push('AS-SEC-018', { path: f.rel, startLine: h.line, endLine: h.line, kind: 'observed', excerpt: excerpt(h.excerpt, 120) });
      }
    }
    if (isDbFile(f.rel) && !isTest && !vendored && !DEV_TOOLING_PATH.test(f.rel)) {
      for (const h of scanDb(f.rel, lines)) push(h.rule, { path: f.rel, startLine: h.line, endLine: h.line, kind: 'observed', excerpt: excerpt(h.excerpt, 120) });
    }
    if (isCloudFile(f.rel) && !isTest && !vendored && !DEV_TOOLING_PATH.test(f.rel)) {
      for (const h of scanCloud(f.rel, lines)) push(h.rule, { path: f.rel, startLine: h.line, endLine: h.line, kind: 'observed', excerpt: excerpt(h.excerpt, 120) });
    }
    if (!isTest && !isDoc && !vendored) {
      const allowFile = corpus.files.find((x) => x.rel === '.archsutra/secret-allowlist.json');
      const allow = allowFile ? parseAllowlist(((await readLines(allowFile)) ?? []).join('\n')) : [];
      for (const h of scanSecretsV2(f.rel, lines, allow, opts.now ?? new Date())) {
        push('AS-SEC-018', { path: f.rel, startLine: h.line, endLine: h.line, kind: 'observed', excerpt: excerpt(h.excerpt, 120) });
      }
    }
    if ((f.ext === '.yaml' || f.ext === '.yml') && !isTest && !isDoc && !vendored) {
      for (const lineIdx of scanK8sPublicExposure(lines, mask)) {
        push('AS-IAC-001', ev(f, lineIdx + 1, lines[lineIdx]));
      }
    }
    for (let i = 0; i < lines.length; i++) {
      const text = lines[i];
      // A leaked key is leaked in a comment, test or README too. Only the generic name=value guess skips tests and docs.
      // Secret checks stay on for a long line. The line-rule expressions below do not: one huge line can hang a backtracking pattern.
      for (const hit of detectSecrets(text).slice(0, 1)) {
        if (hit.kind === 'private-key') {
          if (looksLikeRealKey(lines, i)) push('AS-SEC-002', ev(f, i + 1, '-----BEGIN PRIVATE KEY----- [REDACTED]'));
        } else if (!vendored && !(hit.kind === 'credential-assignment' && (isTest || isDoc))) {
          const where = isTest ? ' (test file)' : isDoc ? ' (documentation)' : mask[i] ? ' (comment)' : '';
          push('AS-SEC-001', { ...ev(f, i + 1, text), excerpt: `${hit.kind}${where}: ${excerpt(text, 80)}` });
        }
      }
      if (text.length > 2000) continue;
      if (credential?.test(text) && !text.trimStart().startsWith('#')) {
        push('AS-SEC-001', { path: f.rel, startLine: i + 1, endLine: i + 1, kind: 'observed', excerpt: `credential-file: ${path.posix.basename(f.rel)} holds a filled-in credential [REDACTED]` });
        continue;
      }
      for (const r of ALL_LINE_RULES) {
        if (r.codeOnly && !isCode && !r.exts?.has(f.ext)) continue;
        if (r.exts && !r.exts.has(f.ext)) continue;
        if (r.skipTests && isTest) continue;
        if (isDoc || vendored || mask[i]) continue;
        if (r.re.test(text) && (!r.also || r.also(text)) && (!r.near || r.near.test(lines.slice(Math.max(0, i - 5), i + 6).join('\n'))) && !(r.rule === 'AS-IAC-001' && publicWebPort(lines, i))) {
          push(r.rule, ev(f, i + 1, text));
          if (r.rule === 'AS-SEC-004') dangerFiles.add(f.rel);
        }
      }
      if (isCode && !isTest && !vendored && !mask[i] && SQL_OPENER.test(text)) {
        const block = lines.slice(i, i + 8).join('\n');
        if (SQL_BLOCK.test(block) && /\b(select|insert|update|delete)\b[\s\S]*\b(from|into|set|where|values)\b/i.test(block)) push('AS-SEC-005', ev(f, i + 1, text));
      }
      if (isCode && !isTest && !vendored && !mask[i] && usesShell && SHELL_EXEC.test(text)) {
        push('AS-SEC-004', ev(f, i + 1, text));
        dangerFiles.add(f.rel);
      }
      if (isCode && !isTest && /\b(?:openai|anthropic|chat\.completions|messages\.create|generateContent|ChatCompletion)\b/i.test(text)) {
        llmFiles.push({ f, line: i + 1, text });
      }
    }
  }

  for (const r of ALL_LINE_RULES) {
    const hits = byRule.get(r.rule);
    if (hits?.length) drafts.push(r.make(hits));
  }

  if (opts.history) for (const e of await scanHistory(root, opts.historyLimit)) push('AS-SEC-001', e);

  const secretHits = byRule.get('AS-SEC-001');
  if (secretHits?.length) {
    drafts.push({
      rule: 'AS-SEC-001', title: 'Possible hard-coded credential', category: 'security', severity: 'critical',
      // Hits only in tests, docs or comments are more often samples than live keys.
      confidence: secretHits.every((e) => /^[\w-]+ \((?:test file|documentation|comment)\)/.test(e.excerpt ?? '')) ? 'low' : 'medium',
      evidence: secretHits,
      impact: 'A leaked credential gives direct access to the protected system and lives forever in git history.',
      whyItMatters: 'Secrets in source are the most common cause of avoidable breaches.',
      fix: 'Revoke and rotate the credential first. Load it from environment variables or a secret manager. Purge history only after rotation.',
      verification: 'Run a dedicated scanner (e.g. gitleaks) over full history; confirm the old credential is revoked.',
      acceptanceCriteria: 'No credentials in the working tree or history; rotation recorded.',
      effort: 'S', ownerType: 'application developer + security',
      caveats: 'Pattern match. Values are redacted in this report. Hits in tests, docs and comments are labelled and may be samples.',
      references: ['https://owasp.org/Top10/A07_2021-Identification_and_Authentication_Failures/'],
    });
  }
  const keyHits = byRule.get('AS-SEC-002');
  if (keyHits?.length) {
    drafts.push({
      rule: 'AS-SEC-002', title: 'Private key material committed', category: 'security', severity: 'critical', confidence: 'high',
      evidence: keyHits,
      impact: 'Anyone with repository read access can impersonate the key owner.',
      whyItMatters: 'Private keys must never leave their trust boundary.',
      fix: 'Treat the key as compromised: rotate it, remove the file, and store keys in a secret manager.',
      verification: 'Confirm the old key no longer authenticates; re-scan history.',
      acceptanceCriteria: 'No private key files in the repository; the replaced key is revoked.',
      effort: 'S', ownerType: 'security',
      caveats: 'A public documentation sample key may trigger this; verify it is not used anywhere.',
      references: [],
    });
  }
  const archBig = byRule.get('AS-ARC-003');
  if (archBig?.length) {
    drafts.push({
      rule: 'AS-ARC-003', title: 'Very large source files (low cohesion risk)', category: 'maintainability', severity: 'low', confidence: 'medium',
      evidence: archBig,
      impact: 'Large files attract unrelated changes, raise merge conflicts, and are hard to test.',
      whyItMatters: 'Cohesion is a leading indicator of change cost.',
      fix: 'Split by responsibility along existing seams; add characterization tests first.',
      verification: 'Track file length and change frequency before and after.',
      acceptanceCriteria: 'No production source file above 1000 lines without a recorded exception.',
      effort: 'M', ownerType: 'application developer',
      caveats: 'Generated code and data tables are legitimately large.',
      references: [],
    });
  }

  // ---- Committed .env files --------------------------------------------
  const envFiles = corpus.files.filter((f) => /(^|\/)\.env(\.[^/]+)?$/.test(f.rel) && !/\.(example|sample|template)$/.test(f.rel));
  if (envFiles.length) {
    drafts.push({
      rule: 'AS-SEC-003', title: 'Environment file present in repository tree', category: 'security', severity: 'high', confidence: 'medium',
      evidence: envFiles.map((f) => ({ path: f.rel, kind: 'observed' as const, excerpt: '(contents not read into report)' })),
      impact: 'Environment files usually hold credentials.',
      whyItMatters: 'Config with secrets must stay out of version control.',
      fix: 'Add to .gitignore, commit a .env.example with placeholders, rotate any real values.',
      verification: '`git ls-files | grep .env` returns only example files.',
      acceptanceCriteria: 'Only *.example env files are tracked.',
      effort: 'S', ownerType: 'application developer',
      caveats: 'The file may be untracked on disk; this scan reads the working tree, not git state.',
      references: [],
    });
  }

  // ---- Architecture: cycles and layering --------------------------------
  if (map.cycles.length) {
    const evid: Evidence[] = [];
    for (const comp of map.cycles) {
      for (const e of map.edges) if (comp.includes(e.from) && comp.includes(e.to)) evid.push(e.example);
    }
    drafts.push({
      rule: 'AS-ARC-001', title: `Circular dependency between modules (${map.cycles.map((c) => c.join(' <-> ')).join('; ')})`,
      category: 'architecture', severity: 'medium', confidence: 'high',
      evidence: evid,
      impact: 'Cyclic modules cannot be understood, tested, versioned or deployed independently.',
      whyItMatters: 'Acyclic dependencies keep change local and make extraction (e.g. to a service) feasible.',
      fix: 'Extract the shared concept into a lower-level module or invert one dependency behind an interface.',
      verification: 'Re-run `archsutra map`; cycles list must be empty. Add the check to CI.',
      acceptanceCriteria: 'archsutra map reports zero module cycles.',
      effort: 'M', ownerType: 'tech lead',
      caveats: 'Module = top-level directory heuristic; a cycle between sub-folders of one deliberate unit may be acceptable.',
      references: ['https://en.wikipedia.org/wiki/Acyclic_dependencies_principle'],
    });
  }

  const layerEvidence: Evidence[] = [];
  if (loaded.config.preset !== 'none') {
  for (const f of corpus.files) {
    if (!CODE_EXT.has(f.ext) || TEST_PATH.test(f.rel)) continue;
    const from = layerOf(f.rel);
    if (from < 1) continue;
    const lines = await readLines(f);
    if (!lines) continue;
    const lmask = commentMask(lines, f.ext);
    lines.forEach((text, i) => {
      if (lmask[i]) return;
      const m = /(?:from\s+|import\s*\(\s*|require\s*\(\s*)(['"])(\.{1,2}\/[^'"]*)\1/.exec(text);
      if (!m) return;
      const target = path.posix.normalize(path.posix.join(path.posix.dirname(f.rel), m[2]));
      const to = layerOf(target);
      if (to >= 0 && to < from) layerEvidence.push(ev(f, i + 1, text));
    });
  }
  }
  if (layerEvidence.length) {
    drafts.push({
      rule: 'AS-ARC-002', title: 'Lower layer depends on a higher layer', category: 'architecture', severity: 'medium', confidence: 'medium',
      evidence: layerEvidence,
      impact: 'Data or service code that imports presentation code inverts the intended dependency direction and blocks reuse.',
      whyItMatters: 'Layer direction is what keeps business and data logic independent of delivery mechanisms.',
      fix: 'Move shared types down, or introduce an interface owned by the lower layer and implemented above.',
      verification: 'Add a dependency-direction fitness test (e.g. dependency-cruiser, ArchUnit) and run it in CI.',
      acceptanceCriteria: 'No import from data/service layers into presentation layers.',
      effort: 'M', ownerType: 'tech lead',
      caveats: 'Layers are inferred from folder names (controllers, services, repositories...). Verify your real layering.',
      references: ['https://c4model.com/'],
    });
  }

  // ---- Operations and delivery -----------------------------------------
  const hasCi = hasFile(/^\.github\/workflows\/|^\.gitlab-ci\.yml$|^azure-pipelines\.yml$|^Jenkinsfile$|^\.circleci\//);
  const hasTests = corpus.files.some((f) => TEST_PATH.test(f.rel));
  const codeCount = corpus.files.filter((f) => CODE_EXT.has(f.ext)).length;
  if (codeCount > 0 && !hasCi) {
    drafts.push({
      rule: 'AS-OPS-001', title: 'No CI pipeline configuration found', category: 'operability', severity: 'medium', confidence: 'medium',
      evidence: [{ path: '.', kind: 'unknown', excerpt: 'No GitHub Actions, GitLab CI, Azure Pipelines, Jenkins or CircleCI files found' }],
      impact: 'Regressions and architecture drift are not caught automatically.',
      whyItMatters: 'Automated gates are the cheapest enforcement of architectural rules.',
      fix: 'Add CI that builds, tests, lints and runs dependency/secret scans on every pull request.',
      verification: 'Open a PR and confirm the pipeline runs.',
      acceptanceCriteria: 'A required status check runs build + tests on every PR.',
      effort: 'S', ownerType: 'DevOps',
      caveats: 'CI may live outside this repository.',
      references: [],
    });
  }
  if (codeCount > 0 && !hasTests) {
    drafts.push({
      rule: 'AS-OPS-002', title: 'No test files found', category: 'maintainability', severity: 'medium', confidence: 'medium',
      evidence: [{ path: '.', kind: 'unknown', excerpt: 'No test/, tests/, __tests__, *.test.*, *.spec.* or *_test.* files found' }],
      impact: 'Refactoring and modernization are high-risk without a safety net.',
      whyItMatters: 'Tests are the precondition for safe evolution.',
      fix: 'Add characterization tests around critical paths before changing them.',
      verification: 'Run the suite in CI and track coverage trend.',
      acceptanceCriteria: 'Critical user journeys have automated tests that run in CI.',
      effort: 'L', ownerType: 'application developer',
      caveats: 'Tests may live in another repository.',
      references: [],
    });
  }
  for (const f of corpus.files.filter((x) => /(^|\/)Dockerfile(\.[\w.-]+)?$/.test(x.rel) && !TEST_PATH.test(x.rel) && !DEV_TOOLING_PATH.test(x.rel))) {
    const lines = (await readLines(f)) ?? [];
    const users = lines.filter((l) => /^\s*USER\s+/i.test(l));
    const last = users[users.length - 1] ?? '';
    if (!users.length || /^\s*USER\s+(root|0)\b/i.test(last)) {
      push('AS-OPS-003', { path: f.rel, startLine: 1, endLine: Math.max(1, lines.length), kind: 'observed', excerpt: users.length ? last.trim() : 'no USER instruction' });
    }
    if (lines.some((l) => /^\s*FROM\s+\S+:latest\b|^\s*FROM\s+[^:\s@]+\s*(?:AS\s+\S+)?$/i.test(l))) {
      push('AS-SUP-003', { path: f.rel, kind: 'observed', excerpt: 'base image not pinned to a version or digest' });
    }
  }
  if (byRule.get('AS-OPS-003')?.length) {
    drafts.push({
      rule: 'AS-OPS-003', title: 'Container runs as root', category: 'security', severity: 'medium', confidence: 'high',
      evidence: byRule.get('AS-OPS-003')!,
      impact: 'A compromised process has root inside the container, easing escape and file tampering.',
      whyItMatters: 'Non-root containers are baseline hardening.',
      fix: 'Create an unprivileged user and add `USER <name>` before the entrypoint.',
      verification: '`docker run --rm image id` shows a non-zero uid.',
      acceptanceCriteria: 'Final image stage runs as a non-root user.',
      effort: 'S', ownerType: 'DevOps',
      caveats: 'Some build-only stages legitimately use root; only the final stage matters.',
      references: ['https://docs.docker.com/build/building/best-practices/#user'],
    });
  }
  if (byRule.get('AS-SUP-003')?.length) {
    drafts.push({
      rule: 'AS-SUP-003', title: 'Container base image not pinned', category: 'supply-chain', severity: 'low', confidence: 'medium',
      evidence: byRule.get('AS-SUP-003')!,
      impact: 'Builds are not reproducible and can silently pick up a compromised or breaking image.',
      whyItMatters: 'Pinning is a core supply-chain control.',
      fix: 'Pin to a specific version tag, ideally with a digest, and update via automated PRs.',
      verification: 'Rebuild twice and compare image digests.',
      acceptanceCriteria: 'All FROM lines specify an explicit version or digest.',
      effort: 'S', ownerType: 'DevOps',
      caveats: 'Multi-stage references to earlier stages are not images.',
      references: [],
    });
  }

  // ---- Supply chain -----------------------------------------------------
  const lockNames = ['package-lock.json', 'pnpm-lock.yaml', 'yarn.lock', 'bun.lockb', 'bun.lock'];
  const unlocked: Evidence[] = [];
  const latest: Evidence[] = [];
  for (const f of corpus.files.filter((x) => path.posix.basename(x.rel) === 'package.json' && !TEST_PATH.test(x.rel))) {
    const dir = path.posix.dirname(f.rel);
    const hasLock = lockNames.some((l) => names.has(dir === '.' ? l : `${dir}/${l}`)) || (dir !== '.' && lockNames.some((l) => names.has(l)));
    const pkg = await readJson(f.abs);
    if (!pkg) {
      failedChecks.push(`Could not parse ${f.rel}`);
      continue;
    }
    const deps = { ...(pkg.dependencies as object | undefined), ...(pkg.devDependencies as object | undefined) } as Record<string, string>;
    if (!hasLock && Object.keys(deps).length) unlocked.push({ path: f.rel, kind: 'observed', excerpt: 'no lockfile next to or above this package.json' });
    for (const [n, v] of Object.entries(deps)) if (v === 'latest' || v === '*') latest.push({ path: f.rel, kind: 'observed', excerpt: `${n}: ${v}` });
  }
  if (unlocked.length) {
    drafts.push({
      rule: 'AS-SUP-001', title: 'Dependency manifest without lockfile', category: 'supply-chain', severity: 'medium', confidence: 'high',
      evidence: unlocked,
      impact: 'Installs are not reproducible; a compromised new release can enter automatically.',
      whyItMatters: 'Lockfiles pin the exact dependency tree that was tested.',
      fix: 'Commit the lockfile and install with `npm ci` (or equivalent) in CI.',
      verification: 'CI uses a frozen/locked install.',
      acceptanceCriteria: 'Every manifest has a committed lockfile.',
      effort: 'S', ownerType: 'application developer',
      caveats: 'Workspaces may keep a single lockfile at the repo root (checked).',
      references: [],
    });
  }
  if (latest.length) {
    drafts.push({
      rule: 'AS-SUP-002', title: 'Unpinned dependency ranges ("latest" or "*")', category: 'supply-chain', severity: 'medium', confidence: 'high',
      evidence: latest,
      impact: 'Any future release, including a malicious one, is accepted.',
      whyItMatters: 'Unbounded ranges defeat review and reproducibility.',
      fix: 'Use a bounded semver range and rely on the lockfile plus automated update PRs.',
      verification: 'Manifest scan shows no "latest" or "*".',
      acceptanceCriteria: 'No dependency uses latest or *.',
      effort: 'S', ownerType: 'application developer',
      caveats: 'None known.',
      references: [],
    });
  }

  drafts.push(...cicdDrafts(byRule));
  drafts.push(...dbDrafts(byRule));
  drafts.push(...cloudDrafts(byRule));
  drafts.push(...secretV2Drafts(byRule.get('AS-SEC-018') ?? []));
  drafts.push(...dbDrafts(byRule));
  drafts.push(...cloudDrafts(byRule));
  drafts.push(...secretV2Drafts(byRule.get('AS-SEC-018') ?? []));

  // ---- Dependency intel, end-of-life and licences ----------------------
  const scan = await collectPackages(corpus);
  failedChecks.push(...scan.failed);
  drafts.push(...hygieneDrafts(scan.pkgs));
  if (opts.intel) {
    drafts.push(...(await intelDrafts(corpus, scan, opts.intel)));
    if (opts.intel.ok && opts.intel.bundle) drafts.push(...eolDrafts(evaluateEol(await inventory(corpus), opts.intel.bundle, opts.now ?? new Date())));
  }
  const policyFile = corpus.files.find((x) => x.rel === '.archsutra/licences.json');
  if (policyFile) {
    const parsed = parsePolicy(((await readLines(policyFile)) ?? []).join('\n'));
    failedChecks.push(...parsed.errors.map((e) => `.archsutra/licences.json: ${e}`));
    drafts.push(...licenceDrafts(evaluateLicences(scan.pkgs, parsed.policy)));
  }

  // ---- AI / agent risks -------------------------------------------------
  if (llmFiles.length && dangerFiles.size) {
    const both = llmFiles.filter((l) => dangerFiles.has(l.f.rel));
    if (both.length) {
      drafts.push({
        rule: 'AS-AI-001', title: 'LLM call in the same file as dynamic code or shell execution', category: 'ai-security', severity: 'info', confidence: 'low',
        evidence: both.map((b) => ev(b.f, b.line, b.text, 'inferred')),
        impact: 'Model output (which can be steered by prompt injection) may reach an execution sink.',
        whyItMatters: 'LLM output must be treated as untrusted input (OWASP LLM Top 10).',
        fix: 'Never execute model output directly. Use allowlisted tools with schema-validated arguments, sandboxing and human approval for side effects.',
        verification: 'Red-team with injected instructions in retrieved content; confirm no unapproved side effect.',
        acceptanceCriteria: 'No path from model output to eval/exec without validation and approval.',
        effort: 'M', ownerType: 'AI engineer + security',
        caveats: 'Co-location only; data flow is not proven.',
        references: ['https://genai.owasp.org/llm-top-10/'],
      });
    }
  }

  // ---- Documentation ----------------------------------------------------
  const hasReadme = hasFile(/^readme(\.\w+)?$/i);
  const hasAdr = corpus.files.some((f) => /\.md$/i.test(f.rel) && /(^|\/)(adr|adrs|decisions)\//i.test(f.rel));
  if (codeCount > 0 && !hasReadme) {
    drafts.push({
      rule: 'AS-DOC-001', title: 'No README at repository root', category: 'developer-experience', severity: 'low', confidence: 'high',
      evidence: [{ path: '.', kind: 'observed', excerpt: 'README* not found' }],
      impact: 'New contributors cannot find purpose, setup, or architecture overview.',
      whyItMatters: 'Docs drift starts when the entry point is missing.',
      fix: 'Add a README with purpose, setup, run, test, and an architecture section.',
      verification: 'A new developer runs the project from the README alone.',
      acceptanceCriteria: 'README exists and setup steps were validated on a clean machine.',
      effort: 'S', ownerType: 'tech lead', caveats: 'None known.', references: [],
    });
  }
  if (codeCount > 200 && !hasAdr) {
    drafts.push({
      rule: 'AS-DOC-002', title: 'No architecture decision records found', category: 'governance', severity: 'info', confidence: 'medium',
      evidence: [{ path: '.', kind: 'unknown', excerpt: 'No adr/, adrs/ or decisions/ markdown found' }],
      impact: 'The reasons behind significant decisions are lost, inviting re-litigation.',
      whyItMatters: 'ADRs make trade-offs reviewable and keep architecture knowledge durable.',
      fix: 'Record significant existing decisions as ADRs (see skills/architecture-design/references/adr-template.md).',
      verification: 'Each major technology choice has an ADR.',
      acceptanceCriteria: 'ADR directory exists and new decisions land with a PR.',
      effort: 'S', ownerType: 'architect', caveats: 'Decisions may be tracked in a wiki.', references: ['https://adr.github.io/'],
    });
  }

  const extra = await uniqueDrafts(root, corpus, map);
  drafts.push(...extra.drafts);
  failedChecks.push(...extra.failed);

  // ---- Assign stable IDs ------------------------------------------------
  const sevOrder: Record<Severity, number> = { critical: 0, high: 1, medium: 2, low: 3, info: 4 };
  // Fingerprints come first, so suppressing one location never changes the identity of another.
  const stamped = drafts.map((d) => {
    const prints = fingerprints(d.rule, d.evidence.map((e) => ({ ...e, fingerprint: undefined })));
    const [cwe, owasp] = ALL_CLASSIFICATION[d.rule] ?? [];
    return { ...d, ...(cwe ? { cwe, owasp } : {}), evidence: d.evidence.map((e, i) => ({ ...e, fingerprint: prints[i] })) };
  });
  const { visible, hidden } = applySuppressions(stamped, await loadSuppressions(root));
  visible.sort((a, b) => sevOrder[a.severity] - sevOrder[b.severity] || a.rule.localeCompare(b.rule));
  // Numbered within a rule, so fixing one finding never renames another.
  const seen = new Map<string, number>();
  const withId = <T extends Draft>(x: T): T & Finding => {
    const n = (seen.get(x.rule) ?? 0) + 1;
    seen.set(x.rule, n);
    return { ...x, id: `${x.rule}#${String(n).padStart(3, '0')}`, status: 'open' as const };
  };
  const findings: Finding[] = visible.map(withId);
  const suppressed = hidden.map(withId);
  const ready = await readinessEntries(corpus, map);
  const result: AuditResult = { map, findings, suppressed, scorecard: opts.noScore ? [] : scorecard(findings, codeCount, map.coverage, ready), failedChecks };
  if (opts.useCache) await writeScanCache(root, corpus, result);
  return result;
}

/** Rules that can lower each rating. */
const RULES_PER_CATEGORY: Record<string, number> = { Security: 19 + CICD_RULE_IDS.length + DB_RULE_IDS.length + CLOUD_RULE_IDS.length + 1 + 11, Maintainability: 9, Operability: 2, 'Supply chain': 6, 'Developer experience': 2 };

function scorecard(findings: Finding[], codeCount: number, coverage: AuditResult['map']['coverage'], ready: ScoreEntry[]): ScoreEntry[] {
  const cats: Record<string, string[]> = {
    Security: ['security', 'ai-security'],
    Maintainability: ['maintainability', 'architecture'],
    Operability: ['operability', 'infrastructure'],
    'Supply chain': ['supply-chain'],
    'Developer experience': ['developer-experience', 'governance'],
  };
  const found = coverage.folders.reduce((n, f) => n + f.total, 0);
  const share = found ? Math.round((coverage.filesScanned / found) * 100) : 100;
  const out: ScoreEntry[] = [];
  for (const [label, keys] of Object.entries(cats)) {
    const rules = RULES_PER_CATEGORY[label];
    if (codeCount === 0) {
      out.push({ category: label, rating: 'not assessed', basis: 'No source files recognised.', rules: 0, confidence: 'none' });
      continue;
    }
    const fs = findings.filter((f) => keys.includes(f.category));
    const crit = fs.filter((f) => f.severity === 'critical').length;
    const high = fs.filter((f) => f.severity === 'high').length;
    const med = fs.filter((f) => f.severity === 'medium').length;
    const low = fs.filter((f) => f.severity === 'low').length;
    const rating: ScoreEntry['rating'] = crit ? 'critical' : high ? 'weak' : med || low >= 3 ? 'adequate' : 'no findings';
    // A handful of rules can never support high confidence, however much was read.
    const confidence: ScoreEntry['confidence'] = coverage.truncated || share < 80 || codeCount < 5 ? 'low' : share < 100 || rules < 10 ? 'medium' : 'high';
    out.push({ category: label, rating, rules, confidence, basis: `${fs.length} finding(s): ${crit} critical, ${high} high, ${med} medium, ${low} low. ${rules} rule(s), ${share}% of listed files scanned. Absence of findings is not proof of quality.` });
  }
  out.push(...ready);
  return out;
}
