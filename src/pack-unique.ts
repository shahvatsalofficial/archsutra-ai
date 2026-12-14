// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah

import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { loadConfig } from './config.js';
import { TEST_PATH } from './heuristics.js';
import { verifyEnvelope, type ReportEnvelope } from './sign.js';
import { readLines } from './fsutil.js';
import type { Draft } from './rules-extra.js';
import { excerpt } from './redact.js';
import type { ArchMap, Corpus, Evidence, Severity } from './types.js';

export const UNIQUE_CLASSIFICATION: Record<string, [string, string]> = {
  'AS-AGT-001': ['CWE-116', 'A03:2021'],
  'AS-AGT-002': ['CWE-269', 'A04:2021'],
  'AS-WEB-001': ['CWE-614', 'A05:2021'],
  'AS-WEB-002': ['CWE-352', 'A01:2021'],
  'AS-WEB-003': ['CWE-601', 'A01:2021'],
  'AS-WEB-004': ['CWE-200', 'A05:2021'],
  'AS-PRV-001': ['CWE-532', 'A09:2021'],
  'AS-MOB-001': ['CWE-312', 'A02:2021'],
  'AS-MOB-002': ['CWE-749', 'A04:2021'],
  'AS-MOB-003': ['CWE-732', 'A01:2021'],
  'AS-TNT-001': ['CWE-74', 'A03:2021'],
  'AS-FIT-001': ['CWE-710', 'A04:2021'],
  'AS-FIT-002': ['CWE-1047', 'A04:2021'],
  'AS-FIT-003': ['CWE-710', 'A04:2021'],
  'AS-PLG-001': ['CWE-710', 'A04:2021'],
};

function rx(parts: readonly string[], flags = ''): RegExp {
  return new RegExp(parts.join(''), flags);
}

const COOKIE = rx(['httpOnly', ':\\s*', 'false']);
const CSRF = rx(['csrf', '(?:\\s*:\\s*', 'false|\\(\\)\\.disable)']);
const REDIR = rx(['redirect', '\\(\\s*', 'req']);
const INTROSPECTION = rx(['introspection', ':\\s*', 'true']);
const LOG_PII = rx(['console', '\\.(?:log|info|debug|warn)\\([^\\n]{0,120}\\b(?:email|ssn|password)\\b']);
const BACKUP = rx(['allowBackup', '\\s*=\\s*', '"true"']);
const NODE_INT = rx(['nodeIntegration', ':\\s*', 'true']);
const READ_TRUE = rx(['"\\.read"', '\\s*:\\s*', 'true']);
const WRITE_TRUE = rx(['"\\.write"', '\\s*:\\s*', 'true']);
const TOOLS_STAR = rx(['"tools"', '\\s*:\\s*', '(?:"\\*"|\\[\\s*"\\*"\\s*\\])']);

const SOURCE: Record<string, RegExp> = {
  js: rx(['req', '(?:uest)?\\.(?:query|body|params)']),
  py: rx(['request', '\\.(?:args|form|values|json)']),
  java: rx(['request', '\\.getParameter\\s*\\(']),
  go: rx(['r', '\\.URL\\.Query\\(\\)']),
  php: rx(['\\$_(?:GET|POST|REQUEST)\\b']),
  cs: rx(['Request', '\\.Query\\b']),
};
const SINK: Record<string, RegExp> = {
  js: rx(['\\.(?:query|execute|exec)\\s*\\(|innerHTML\\s*=']),
  py: rx(['\\.(?:execute|system)\\s*\\(|pickle\\.loads\\s*\\(']),
  java: rx(['\\.execute(?:Query|Update)?\\s*\\(']),
  go: rx(['\\.(?:Query|Exec)\\s*\\(|exec\\.Command\\s*\\(']),
  php: rx(['\\b(?:mysqli_query|shell_exec|system)\\s*\\(']),
  cs: rx(['Execute(?:NonQuery|Reader)?\\s*\\(']),
};

const FAMILY: Record<string, string> = {
  '.js': 'js', '.jsx': 'js', '.mjs': 'js', '.cjs': 'js', '.ts': 'js', '.tsx': 'js',
  '.py': 'py', '.java': 'java', '.go': 'go', '.php': 'php', '.cs': 'cs',
};

const SKIP_NAME = new Set(['req', 'request', 'query', 'body', 'params', 'args', 'user', 'input', 'data', 'self', 'this', 'true', 'false', 'null', 'return', 'const', 'function', 'string']);

function draft(rule: string, title: string, category: string, severity: Severity, confidence: Draft['confidence'], evidence: Evidence[], caveat: string): Draft {
  return {
    rule, title, category, severity, confidence, evidence,
    impact: `${title}. Treat the match as a lead, not as proof of exploit.`,
    whyItMatters: 'The pattern is local and incomplete. A reviewer still has to confirm data flow.',
    fix: 'Change the matched line, or suppress it with a reason and an owner.',
    verification: 'Re-run archsutra audit on this path.',
    acceptanceCriteria: 'The matched line is gone, or a suppression names the owner and the reason.',
    effort: 'S', ownerType: 'application developer', caveats: caveat, references: [],
  };
}

function hit(file: string, line: number, text: string): Evidence {
  return { path: file, startLine: line, endLine: line, kind: 'observed', excerpt: excerpt(text, 120) };
}

export function hasHiddenUnicode(text: string): boolean {
  for (const ch of text) {
    const c = ch.codePointAt(0) ?? 0;
    if ((c >= 0x202a && c <= 0x202e) || (c >= 0x2066 && c <= 0x2069) || (c >= 0x200b && c <= 0x200f) || c === 0xfeff) return true;
  }
  return false;
}

function agentFile(rel: string): boolean {
  const base = path.posix.basename(rel);
  return base === 'mcp.json' || base === 'SKILL.md' || rel.endsWith('.mdc');
}

function taint(rel: string, ext: string, lines: string[]): Evidence | undefined {
  const family = FAMILY[ext];
  if (!family) return undefined;
  const source = SOURCE[family];
  const sink = SINK[family];
  const names = new Set<string>();
  const sourceLines: number[] = [];
  lines.forEach((text, i) => {
    if (!source.test(text)) return;
    sourceLines.push(i + 1);
    for (const match of text.matchAll(/\b([A-Za-z_][A-Za-z0-9_]{2,40})\b/g)) {
      if (!SKIP_NAME.has(match[1])) names.add(match[1]);
    }
  });
  if (!names.size) return undefined;
  for (let i = 0; i < lines.length; i++) {
    if (!sink.test(lines[i])) continue;
    for (const name of names) {
      if (new RegExp(`\\b${name}\\b`).test(lines[i])) return hit(rel, i + 1, lines[i]);
    }
  }
  if (!sourceLines.length) return undefined;
  return undefined;
}

async function pluginDrafts(root: string, corpus: Corpus): Promise<{ drafts: Draft[]; failed: string[] }> {
  const dir = path.join(root, '.archsutra', 'plugins');
  let names: string[];
  try {
    names = await readdir(dir);
  } catch {
    return { drafts: [], failed: [] };
  }
  const drafts: Draft[] = [];
  const failed: string[] = [];
  for (const name of names.slice(0, 20)) {
    if (!/^[a-z0-9-]{1,40}$/.test(name)) continue;
    const base = path.join(dir, name);
    try {
      const raw = await readFile(path.join(base, 'pack.json'), 'utf8');
      const pub = await readFile(path.join(base, 'pack.pub'), 'utf8');
      const envelope = JSON.parse(await readFile(path.join(base, 'pack.dsse.json'), 'utf8')) as ReportEnvelope;
      const verified = verifyEnvelope(envelope, pub);
      if (!verified.ok || verified.payload.toString('utf8') !== raw) {
        failed.push(`Plugin ${name} signature does not match pack.json. It was not loaded.`);
        continue;
      }
      const pack = JSON.parse(raw) as { rules?: { id?: string; pattern?: string; severity?: Severity }[] };
      const rules = Array.isArray(pack.rules) ? pack.rules.slice(0, 40) : [];
      for (const rule of rules) {
        if (!rule.pattern || rule.pattern.length < 4 || rule.pattern.length > 80 || !rule.id || rule.id.startsWith('AS-')) continue;
        const evidence: Evidence[] = [];
        for (const file of corpus.files) {
          if (evidence.length >= 10 || TEST_PATH.test(file.rel)) continue;
          const lines = await readLines(file);
          const line = lines?.findIndex((row) => row.includes(rule.pattern as string)) ?? -1;
          if (lines && line >= 0) evidence.push(hit(file.rel, line + 1, lines[line]));
        }
        if (evidence.length) {
          drafts.push(draft('AS-PLG-001', `Plugin ${name} rule ${rule.id}`, 'architecture', rule.severity ?? 'low', 'low', evidence, 'Plugin rules are literal substrings. The signature matches the key shipped beside the pack. That key is not a public trust root.'));
        }
      }
    } catch {
      failed.push(`Plugin ${name} is unsigned or unreadable. It was not loaded.`);
    }
  }
  return { drafts, failed };
}

export async function uniqueDrafts(root: string, corpus: Corpus, map: ArchMap): Promise<{ drafts: Draft[]; failed: string[] }> {
  const loaded = await loadConfig(root);
  const drafts: Draft[] = [];
  const failed = loaded.error ? [loaded.error] : [];
  const grouped = new Map<string, Evidence[]>();
  const add = (rule: string, evidence: Evidence): void => {
    const list = grouped.get(rule) ?? [];
    if (list.length >= 30) return;
    list.push(evidence);
    grouped.set(rule, list);
  };

  for (const file of corpus.files) {
    if (TEST_PATH.test(file.rel)) continue;
    const lines = await readLines(file);
    if (!lines) continue;
    const text = lines.join('\n');
    if (agentFile(file.rel) && hasHiddenUnicode(text)) add('AS-AGT-001', hit(file.rel, 1, 'hidden unicode in an agent or MCP file'));
    if (path.posix.basename(file.rel) === 'mcp.json' && TOOLS_STAR.test(text)) add('AS-AGT-002', hit(file.rel, 1, 'mcp tools wildcard'));
    lines.forEach((line, i) => {
      if (COOKIE.test(line)) add('AS-WEB-001', hit(file.rel, i + 1, line));
      if (CSRF.test(line)) add('AS-WEB-002', hit(file.rel, i + 1, line));
      if (REDIR.test(line)) add('AS-WEB-003', hit(file.rel, i + 1, line));
      if (INTROSPECTION.test(line)) add('AS-WEB-004', hit(file.rel, i + 1, line));
      if (LOG_PII.test(line)) add('AS-PRV-001', hit(file.rel, i + 1, line));
      if (file.rel.endsWith('AndroidManifest.xml') && BACKUP.test(line)) add('AS-MOB-001', hit(file.rel, i + 1, line));
      if (NODE_INT.test(line)) add('AS-MOB-002', hit(file.rel, i + 1, line));
    });
    if ((file.rel.endsWith('.rules') || file.rel.endsWith('database.rules.json')) && READ_TRUE.test(text) && WRITE_TRUE.test(text)) {
      add('AS-MOB-003', hit(file.rel, 1, 'firebase rules allow read and write'));
    }
    const tainted = taint(file.rel, file.ext, lines);
    if (tainted) add('AS-TNT-001', tainted);
    if (!loaded.error) {
      for (const rule of loaded.config.customRules) {
        const line = lines.findIndex((row) => row.includes(rule.pattern));
        if (line >= 0) add('AS-FIT-003', { ...hit(file.rel, line + 1, lines[line]), excerpt: `${rule.id}: ${excerpt(lines[line], 80)}` });
      }
    }
  }

  if (!loaded.error) {
    for (const boundary of loaded.config.boundaries) {
      if (boundary.allow) continue;
      for (const edge of map.edges) {
        if (edge.from.startsWith(boundary.from) && edge.to.startsWith(boundary.to)) {
          add('AS-FIT-001', { path: edge.example.path, startLine: edge.example.startLine, endLine: edge.example.endLine, kind: 'inferred', excerpt: `${edge.from} -> ${edge.to}` });
        }
      }
    }
    for (const fit of loaded.config.fitness) {
      if (fit.maxCycles !== undefined && map.cycles.length > fit.maxCycles) {
        add('AS-FIT-002', { path: '.', kind: 'observed', excerpt: `${map.cycles.length} cycles, budget ${fit.maxCycles}` });
      }
    }
  }

  const titles: Record<string, [string, string, Severity, Draft['confidence'], string]> = {
    'AS-AGT-001': ['Hidden unicode in an agent rule, skill, or MCP file', 'ai-security', 'high', 'high', 'Bidirectional and zero-width characters can hide text from a reviewer.'],
    'AS-AGT-002': ['MCP config allows every tool', 'ai-security', 'high', 'medium', 'A wildcard tool list is not a least-privilege agent boundary.'],
    'AS-WEB-001': ['Cookie flag httpOnly is false', 'security', 'medium', 'medium', 'A script-readable cookie is easier to steal with XSS. Confirm the cookie holds a session.'],
    'AS-WEB-002': ['CSRF protection is disabled', 'security', 'high', 'medium', 'A disabled CSRF check is a pattern, not proof that a state-changing route is exposed.'],
    'AS-WEB-003': ['Redirect target is taken from the request', 'security', 'high', 'medium', 'Intra-line pattern. The value may still be allowlisted.'],
    'AS-WEB-004': ['GraphQL introspection is enabled', 'security', 'low', 'medium', 'Introspection is normal in development. Confirm the environment.'],
    'AS-PRV-001': ['A log call mentions email, ssn, or password', 'security', 'medium', 'low', 'The value may already be redacted. This is not a GDPR record of processing.'],
    'AS-MOB-001': ['Android backup is allowed', 'security', 'medium', 'high', 'allowBackup true can export app data. Confirm the data class.'],
    'AS-MOB-002': ['Electron nodeIntegration is true', 'security', 'high', 'high', 'A renderer with Node integration can turn XSS into code execution.'],
    'AS-MOB-003': ['Firebase rules allow read and write', 'security', 'high', 'high', 'Both flags are true in the same rules file. Other matchers may still constrain the path.'],
    'AS-TNT-001': ['Intra-file source and sink share a name', 'security', 'high', 'low', 'Same file only. No inter-procedural taint. Not a CodeQL result.'],
    'AS-FIT-001': ['Config boundary is crossed', 'architecture', 'medium', 'medium', 'The boundary comes from .archsutra/config.json. Folder names are still a heuristic.'],
    'AS-FIT-002': ['Module cycles exceed the fitness budget', 'architecture', 'medium', 'high', 'Cycles are module-level, not function-level.'],
    'AS-FIT-003': ['Custom literal rule matched', 'architecture', 'low', 'high', 'Custom rules are literal substrings, not regular expressions.'],
  };
  for (const [rule, evidence] of grouped) {
    const meta = titles[rule];
    if (!meta) continue;
    drafts.push(draft(rule, meta[0], meta[1], meta[2], meta[3], evidence, meta[4]));
  }
  const plugins = await pluginDrafts(root, corpus);
  drafts.push(...plugins.drafts);
  failed.push(...plugins.failed);
  return { drafts, failed };
}
