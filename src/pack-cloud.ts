// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah

import type { Draft } from './rules-extra.js';
import type { Confidence, Evidence, Severity } from './types.js';

export interface CloudHit {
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

export const CLOUD_RULES: Record<string, RuleInfo> = {
  'AS-CLD-001': {
    title: 'Cloud IAM policy grants wildcard action or resource', severity: 'high', confidence: 'high', cwe: 'CWE-250', owasp: 'A01:2021',
    impact: 'Over-broad IAM permissions let any compromised workload escalate across the account.',
    fix: 'Restrict IAM actions and resources to the exact service operations and ARNs required.',
    references: ['https://cwe.mitre.org/data/definitions/250.html'],
  },
  'AS-CLD-002': {
    title: 'Cloud object storage allows public access', severity: 'high', confidence: 'high', cwe: 'CWE-284', owasp: 'A01:2021',
    impact: 'Unauthenticated internet users can list or download bucket contents.',
    fix: 'Block public ACLs and policies (`block_public_acls = true`, remove `allUsers`/`public-read`).',
    references: ['https://cwe.mitre.org/data/definitions/284.html'],
  },
  'AS-CLD-003': {
    title: 'Cloud firewall opens sensitive port to 0.0.0.0/0', severity: 'high', confidence: 'high', cwe: 'CWE-284', owasp: 'A05:2021',
    impact: 'Exposes SSH, RDP or database ports to the entire internet.',
    fix: 'Restrict ingress CIDRs to a bastion, VPN or private subnet.',
    references: ['https://cwe.mitre.org/data/definitions/284.html'],
  },
  'AS-CLD-004': {
    title: 'Kubernetes workload runs privileged, as root or on host namespace', severity: 'high', confidence: 'high', cwe: 'CWE-250', owasp: 'A05:2021',
    impact: 'Container breakout grants host-level access to the node and other pods.',
    fix: 'Set `privileged: false`, `runAsNonRoot: true`, and remove `hostNetwork`/`hostPID`/`hostIPC`.',
    references: ['https://kubernetes.io/docs/concepts/security/pod-security-standards/'],
  },
  'AS-CLD-005': {
    title: 'Kubernetes workload mounts host docker.sock or sensitive hostPath', severity: 'high', confidence: 'high', cwe: 'CWE-250', owasp: 'A05:2021',
    impact: 'Mounting the container runtime socket or root filesystem lets the pod control the node.',
    fix: 'Remove `hostPath` mounts to `/` or `docker.sock` and use emptyDir or CSI volumes.',
    references: ['https://kubernetes.io/docs/concepts/security/pod-security-standards/'],
  },
  'AS-CLD-006': {
    title: 'Cloud storage or transport disables encryption or HTTPS', severity: 'medium', confidence: 'high', cwe: 'CWE-319', owasp: 'A02:2021',
    impact: 'Data at rest or in transit is exposed if disks or network traffic are intercepted.',
    fix: 'Set `encrypted = true` and `enable_https_traffic_only = true`.',
    references: ['https://cwe.mitre.org/data/definitions/319.html'],
  },
  'AS-CLD-007': {
    title: 'EC2 instance metadata service allows IMDSv1', severity: 'medium', confidence: 'high', cwe: 'CWE-918', owasp: 'A10:2021',
    impact: 'SSRF vulnerabilities can steal IAM role credentials from the metadata endpoint.',
    fix: 'Set `http_tokens = "required"` to enforce IMDSv2.',
    references: ['https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/configuring-instance-metadata-service.html'],
  },
  'AS-CLD-008': {
    title: 'Cloud audit logging is disabled', severity: 'medium', confidence: 'high', cwe: 'CWE-778', owasp: 'A09:2021',
    impact: 'Unauthorized API calls and data access leave no forensic trail.',
    fix: 'Enable multi-region CloudTrail / audit logging (`enable_logging = true`).',
    references: ['https://cwe.mitre.org/data/definitions/778.html'],
  },
};

export const CLOUD_RULE_IDS = Object.keys(CLOUD_RULES);
export const CLOUD_CLASSIFICATION: Record<string, [string, string]> = Object.fromEntries(
  Object.entries(CLOUD_RULES).map(([id, r]) => [id, [r.cwe, r.owasp]]),
);

const CLOUD_DIRS = new Set(['k8s', 'kubernetes', 'helm', 'charts', 'manifests', 'deploy', 'infra', 'cloudformation', 'cdk']);

export function isCloudFile(rel: string): boolean {
  // Split the path first: one regex over the whole path backtracks badly on repeated folder names.
  const parts = rel.toLowerCase().split('/');
  const base = parts.pop() ?? '';
  if (/\.(?:tf|bicep)$/.test(base)) return true;
  if (/\.ya?ml$/.test(base) && parts.some((dir) => CLOUD_DIRS.has(dir))) return true;
  return /^(?:template|cloudformation|stack)[\w.-]*$/.test(base) && /\.(?:ya?ml|json)$/.test(base);
}

export function scanCloud(rel: string, lines: string[]): CloudHit[] {
  if (!isCloudFile(rel)) return [];
  const hits: CloudHit[] = [];
  const add = (rule: string, line: number, excerpt: string): void => void hits.push({ rule, line, excerpt: excerpt.trim().slice(0, 160) });
  const text = lines.join('\n');
  const isK8s = /\bapiVersion:\s/.test(text) && /\bkind:\s/.test(text);

  lines.forEach((raw, i) => {
    const n = i + 1;
    const l = raw.trim();
    if (!l || l.startsWith('#') || l.startsWith('//')) return;

    if (/(?:"Action"|Action|actions)\s*[:=]\s*(?:\[\s*)?["']\*["']/.test(l)) add('AS-CLD-001', n, l);
    if (/\b(?:acl\s*=\s*["']public-read(?:-write)?["']|allow_blob_public_access\s*[:=]\s*true\b|block_public_acls\s*[:=]\s*false\b|allUsers\b|allAuthenticatedUsers\b)/.test(l)) add('AS-CLD-002', n, l);
    if (/(?:0\.0\.0\.0\/0|::\/0)/.test(l) && /(?:cidr|source_ranges|CidrIp|from_port|to_port|22|3389|5432|3306|6379|27017)/i.test(text.slice(Math.max(0, text.indexOf(raw) - 200), text.indexOf(raw) + 200))) {
      if (/\b(?:22|3389|5432|3306|6379|27017)\b/.test(text.slice(Math.max(0, text.indexOf(raw) - 200), text.indexOf(raw) + 200))) add('AS-CLD-003', n, l);
    }
    if (isK8s && /^(?:privileged|hostNetwork|hostPID|hostIPC):\s*true\b/.test(l)) add('AS-CLD-004', n, l);
    if (isK8s && (/^runAsNonRoot:\s*false\b/.test(l) || /^runAsUser:\s*0\b/.test(l))) add('AS-CLD-004', n, l);
    if (isK8s && /path:\s*['"]?(?:\/var\/run\/docker\.sock|\/run\/docker\.sock|\/)['"]?\s*$/.test(l)) add('AS-CLD-005', n, l);
    if (/^\s*(?:encrypted|enable_https_traffic_only|https_only)\s*[:=]\s*false\b/i.test(l)) add('AS-CLD-006', n, l);
    if (/^\s*http_tokens\s*[:=]\s*["']optional["']/i.test(l)) add('AS-CLD-007', n, l);
    if (/^\s*(?:enable_logging|is_multi_region_trail)\s*[:=]\s*false\b/i.test(l)) add('AS-CLD-008', n, l);
  });
  return hits;
}

export function cloudDrafts(byRule: Map<string, Evidence[]>): Draft[] {
  const out: Draft[] = [];
  for (const [id, info] of Object.entries(CLOUD_RULES)) {
    const evidence = byRule.get(id);
    if (!evidence?.length) continue;
    out.push({
      rule: id, title: info.title, category: 'infrastructure', severity: info.severity, confidence: info.confidence,
      evidence, impact: info.impact, whyItMatters: info.impact, fix: info.fix,
      verification: 'Re-run `archsutra audit` and confirm the IaC finding is resolved.',
      acceptanceCriteria: `No ${id} findings remain in infrastructure definitions.`,
      effort: 'S', ownerType: 'platform engineering',
      caveats: 'Static IaC scan; runtime cloud policies and SCPs are not queried.',
      references: info.references,
    });
  }
  return out;
}
