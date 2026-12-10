// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah

import type { Draft } from './rules-extra.js';
import type { Confidence, Evidence, Severity } from './types.js';

export interface DbHit {
  rule: string;
  line: number;
  excerpt: string;
}

interface RuleInfo {
  title: string;
  severity: Severity;
  confidence: Confidence;
  cwe: string;
  owasp: string;
  impact: string;
  fix: string;
  references: string[];
}

export const DB_RULES: Record<string, RuleInfo> = {
  'AS-DB-001': {
    title: 'Database connection disables TLS', severity: 'high', confidence: 'high', cwe: 'CWE-319', owasp: 'A02:2021',
    impact: 'Credentials and query data travel in cleartext over the network.',
    fix: 'Require TLS (`sslmode=require` or `verify-full`, `ssl=true`, `encrypt=true`) on every database connection.',
    references: ['https://owasp.org/Top10/A02_2021-Cryptographic_Failures/'],
  },
  'AS-DB-002': {
    title: 'Database or cache config disables authentication or binds all interfaces', severity: 'high', confidence: 'high', cwe: 'CWE-306', owasp: 'A07:2021',
    impact: 'Any host that can reach the port can read or overwrite data without credentials.',
    fix: 'Bind to loopback or a private subnet and enable authentication (`requirepass`, `security.enabled: true`, `authorization: enabled`).',
    references: ['https://cwe.mitre.org/data/definitions/306.html'],
  },
  'AS-DB-003': {
    title: 'PostgreSQL pg_hba.conf allows trust or md5 authentication', severity: 'high', confidence: 'high', cwe: 'CWE-287', owasp: 'A07:2021',
    impact: '`trust` skips passwords altogether; `md5` uses a weak password hash.',
    fix: 'Use `scram-sha-256` and restrict CIDR ranges to application subnets.',
    references: ['https://www.postgresql.org/docs/current/auth-pg-hba-conf.html'],
  },
  'AS-DB-004': {
    title: 'Managed database is publicly accessible', severity: 'high', confidence: 'high', cwe: 'CWE-284', owasp: 'A05:2021',
    impact: 'Exposes the database endpoint to the public internet.',
    fix: 'Set `publicly_accessible = false` / `public_network_access_enabled = false` and route through a private VPC or VNet.',
    references: ['https://cwe.mitre.org/data/definitions/284.html'],
  },
  'AS-DB-005': {
    title: 'Database storage encryption is disabled', severity: 'medium', confidence: 'high', cwe: 'CWE-311', owasp: 'A02:2021',
    impact: 'Snapshots and underlying disks are stored unencrypted.',
    fix: 'Enable storage encryption (`storage_encrypted = true` or provider KMS key).',
    references: ['https://cwe.mitre.org/data/definitions/311.html'],
  },
  'AS-DB-006': {
    title: 'Database automated backups are disabled', severity: 'medium', confidence: 'high', cwe: 'CWE-693', owasp: 'A05:2021',
    impact: 'Accidental deletion or ransomware cannot be recovered to a point in time.',
    fix: 'Set `backup_retention_period` to at least 7 days.',
    references: [],
  },
  'AS-DB-007': {
    title: 'Database connection URI contains inline password', severity: 'critical', confidence: 'high', cwe: 'CWE-798', owasp: 'A07:2021',
    impact: 'Anyone with read access to the repository can log into the database.',
    fix: 'Move the password to a secret manager or environment variable and rotate the exposed credential.',
    references: ['https://cwe.mitre.org/data/definitions/798.html'],
  },
  'AS-DB-008': {
    title: 'Streaming, graph or vector database disables access control', severity: 'high', confidence: 'high', cwe: 'CWE-306', owasp: 'A07:2021',
    impact: 'Unauthenticated clients can read or mutate topics, graphs or vector indexes.',
    fix: 'Enable ACLs and authentication before exposing the service.',
    references: ['https://cwe.mitre.org/data/definitions/306.html'],
  },
};

export const DB_RULE_IDS = Object.keys(DB_RULES);
export const DB_CLASSIFICATION: Record<string, [string, string]> = Object.fromEntries(
  Object.entries(DB_RULES).map(([id, r]) => [id, [r.cwe, r.owasp]]),
);

const isDbConfig = (rel: string): boolean =>
  /(?:^|\/)(?:redis|mongod|pg_hba|postgresql|my|mysql|clickhouse|elasticsearch|opensearch|rabbitmq|server|kafka|neo4j|qdrant|milvus|influxdb)[\w.-]*\.(?:conf|cfg|cnf|ya?ml|properties|toml|ini)$/i.test(rel) ||
  /\.(?:tf|tfvars|ya?ml|json|env|properties|toml|ini|ts|js|py|go|java|cs|rb|php)$/i.test(rel);

export function isDbFile(rel: string): boolean {
  return isDbConfig(rel);
}

const URI_PASS = /\b(?:postgres(?:ql)?|mysql|mariadb|mongodb(?:\+srv)?|rediss?|amqp|clickhouse|mssql):\/\/[^/\s:@'"]+:([^/\s@'"]{3,})@/i;
const PLACEHOLDER = /^(?:\$\{?[\w.-]+\}?|<[^>]+>|YOUR_|CHANGEME|EXAMPLE|PASSWORD|PASS|SECRET|\*+|\.\.\.)$/i;

export function scanDb(rel: string, lines: string[]): DbHit[] {
  if (!isDbConfig(rel)) return [];
  const hits: DbHit[] = [];
  const add = (rule: string, line: number, excerpt: string): void => void hits.push({ rule, line, excerpt: excerpt.trim().slice(0, 160) });
  const base = rel.split('/').pop()?.toLowerCase() ?? '';

  lines.forEach((raw, i) => {
    const n = i + 1;
    const l = raw.trim();
    if (!l || l.startsWith('#') || l.startsWith('//')) return;

    const uri = URI_PASS.exec(l);
    const safeLine = uri && !PLACEHOLDER.test(uri[1]) ? l.replace(uri[1], '[REDACTED]') : l;

    if (/\b(?:sslmode\s*=\s*disable|useSSL\s*=\s*false|ssl\s*=\s*false|tls\s*=\s*false|encrypt\s*=\s*false)\b/i.test(l) && /(?:postgres|mysql|mongo|redis|jdbc:|sql|db|database|dsn|uri|url)/i.test(l)) {
      add('AS-DB-001', n, safeLine);
    }
    if (base.includes('redis') && (/^bind\s+0\.0\.0\.0\b/.test(l) || /^protected-mode\s+no\b/i.test(l))) add('AS-DB-002', n, l);
    if ((base.includes('elasticsearch') || base.includes('opensearch')) && /xpack\.security\.enabled\s*:\s*false|plugins\.security\.disabled\s*:\s*true/i.test(l)) add('AS-DB-002', n, l);
    if (base.includes('mongod') && /authorization\s*:\s*disabled/i.test(l)) add('AS-DB-002', n, l);
    if (base.includes('pg_hba') && /^host\S*\s+\S+\s+\S+\s+(?!127\.0\.0\.1\/32|::1\/128)\S+\s+(?:trust|md5)\b/.test(l)) add('AS-DB-003', n, l);
    if (/^\s*(?:publicly_accessible|public_network_access_enabled)\s*[:=]\s*true\b/i.test(l)) add('AS-DB-004', n, l);
    if (/^\s*storage_encrypted\s*[:=]\s*false\b/i.test(l)) add('AS-DB-005', n, l);
    if (/^\s*backup_retention_period\s*[:=]\s*0\b/i.test(l)) add('AS-DB-006', n, l);

    if (uri && !PLACEHOLDER.test(uri[1])) {
      add('AS-DB-007', n, safeLine);
    }
    if (/allow\.everyone\.if\.no\.acl\.found\s*=\s*true|loopback_users\s*=\s*none|NEO4J_AUTH\s*[:=]\s*['"]?none\b/i.test(l)) add('AS-DB-008', n, l);
  });
  return hits;
}

export function dbDrafts(byRule: Map<string, Evidence[]>): Draft[] {
  const out: Draft[] = [];
  for (const [id, info] of Object.entries(DB_RULES)) {
    const evidence = byRule.get(id);
    if (!evidence?.length) continue;
    out.push({
      rule: id, title: info.title, category: 'security', severity: info.severity, confidence: info.confidence,
      evidence, impact: info.impact, whyItMatters: info.impact, fix: info.fix,
      verification: 'Re-run `archsutra audit` and confirm the database finding no longer appears.',
      acceptanceCriteria: `No ${id} findings remain in production database configuration.`,
      effort: 'S', ownerType: 'platform engineering',
      caveats: 'Static configuration check. Verify live cluster settings and network policies separately.',
      references: info.references,
    });
  }
  return out;
}
