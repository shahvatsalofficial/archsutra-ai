// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah

/** Shipped rule ids. Titles match docs/handbook/12-rule-catalog.md. `rules test` checks the ids. */
export interface CatalogRule {
  id: string;
  title: string;
  severity: string;
  confidence: string;
  category: string;
}

export const CATALOG: readonly CatalogRule[] = [
  { id: 'AS-SEC-001', title: 'Possible hard-coded credential', severity: 'critical', confidence: 'medium', category: 'security' },
  { id: 'AS-SEC-002', title: 'Private key material committed', severity: 'critical', confidence: 'high', category: 'security' },
  { id: 'AS-SEC-003', title: 'Environment file present in repository tree', severity: 'high', confidence: 'medium', category: 'security' },
  { id: 'AS-SEC-004', title: 'Dynamic code or shell execution', severity: 'high', confidence: 'medium', category: 'security' },
  { id: 'AS-SEC-005', title: 'SQL built by string concatenation or interpolation', severity: 'high', confidence: 'medium', category: 'security' },
  { id: 'AS-SEC-006', title: 'TLS certificate verification disabled', severity: 'high', confidence: 'high', category: 'security' },
  { id: 'AS-SEC-007', title: 'Unsafe deserialization (Python)', severity: 'high', confidence: 'medium', category: 'security' },
  { id: 'AS-SEC-008', title: 'Weak hash algorithm (MD5 or SHA-1)', severity: 'medium', confidence: 'low', category: 'security' },
  { id: 'AS-SEC-009', title: 'Non-cryptographic randomness for a secret value', severity: 'medium', confidence: 'medium', category: 'security' },
  { id: 'AS-SEC-010', title: 'HTML built from a variable', severity: 'medium', confidence: 'low', category: 'security' },
  { id: 'AS-SEC-011', title: 'Any origin allowed with credentials', severity: 'high', confidence: 'medium', category: 'security' },
  { id: 'AS-SEC-012', title: 'Token signature check disabled', severity: 'high', confidence: 'high', category: 'security' },
  { id: 'AS-SEC-013', title: 'File path taken from the request', severity: 'high', confidence: 'medium', category: 'security' },
  { id: 'AS-SEC-014', title: 'Outbound URL taken from the request', severity: 'high', confidence: 'medium', category: 'security' },
  { id: 'AS-SEC-015', title: 'XML external entities resolved', severity: 'high', confidence: 'medium', category: 'security' },
  { id: 'AS-SEC-016', title: 'OS command built from input', severity: 'high', confidence: 'medium', category: 'security' },
  { id: 'AS-SEC-017', title: 'Weak cipher mode', severity: 'medium', confidence: 'medium', category: 'security' },
  { id: 'AS-IAC-001', title: 'Over-permissive infrastructure configuration', severity: 'medium', confidence: 'medium', category: 'infrastructure' },
  { id: 'AS-ARC-001', title: 'Circular dependency between modules', severity: 'medium', confidence: 'high', category: 'architecture' },
  { id: 'AS-ARC-002', title: 'Lower layer depends on a higher layer', severity: 'medium', confidence: 'medium', category: 'architecture' },
  { id: 'AS-ARC-003', title: 'Very large source files', severity: 'low', confidence: 'medium', category: 'maintainability' },
  { id: 'AS-OPS-001', title: 'No CI pipeline configuration found', severity: 'medium', confidence: 'medium', category: 'operability' },
  { id: 'AS-OPS-002', title: 'No test files found', severity: 'medium', confidence: 'medium', category: 'maintainability' },
  { id: 'AS-OPS-003', title: 'Container runs as root', severity: 'medium', confidence: 'high', category: 'security' },
  { id: 'AS-SUP-001', title: 'Dependency manifest without lockfile', severity: 'medium', confidence: 'high', category: 'supply-chain' },
  { id: 'AS-SUP-002', title: 'Unpinned dependency ranges ("latest" or "*")', severity: 'medium', confidence: 'high', category: 'supply-chain' },
  { id: 'AS-SUP-003', title: 'Container base image not pinned', severity: 'low', confidence: 'medium', category: 'supply-chain' },
  { id: 'AS-AI-001', title: 'LLM call co-located with dynamic code execution', severity: 'info', confidence: 'low', category: 'ai-security' },
  { id: 'AS-DOC-001', title: 'No README at repository root', severity: 'low', confidence: 'high', category: 'developer-experience' },
  { id: 'AS-DOC-002', title: 'No architecture decision records (only if more than 200 source files)', severity: 'info', confidence: 'medium', category: 'governance' },
];

export function catalogById(id: string): CatalogRule | undefined {
  const key = id.toUpperCase();
  return CATALOG.find((rule) => rule.id === key);
}
