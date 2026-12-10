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
  { id: 'AS-SUP-004', title: 'Dependency fetched without integrity or from a non-registry source', severity: 'medium', confidence: 'high', category: 'supply-chain' },
  { id: 'AS-SUP-005', title: 'Dependencies run install scripts', severity: 'info', confidence: 'high', category: 'supply-chain' },
  { id: 'AS-SUP-006', title: 'Dependency name is one edit away from a popular package', severity: 'low', confidence: 'low', category: 'supply-chain' },
  { id: 'AS-INT-001', title: 'Dependency has a known vulnerability', severity: 'varies by advisory', confidence: 'high', category: 'supply-chain' },
  { id: 'AS-INT-002', title: 'Dependency is a known malicious package', severity: 'critical', confidence: 'high', category: 'supply-chain' },
  { id: 'AS-INT-003', title: 'Intel bundle unusable, unsigned or out of date', severity: 'info', confidence: 'high', category: 'supply-chain' },
  { id: 'AS-INT-004', title: 'Dependencies that could not be matched against advisories', severity: 'info', confidence: 'high', category: 'supply-chain' },
  { id: 'AS-EOL-001', title: 'Runtime, database or base image is past end-of-life', severity: 'varies', confidence: 'high', category: 'supply-chain' },
  { id: 'AS-EOL-002', title: 'Support ends within 180 days', severity: 'low', confidence: 'high', category: 'supply-chain' },
  { id: 'AS-EOL-003', title: 'Declared minimum version is past end-of-life', severity: 'info', confidence: 'medium', category: 'supply-chain' },
  { id: 'AS-LIC-001', title: 'Dependency licence is denied by policy', severity: 'high', confidence: 'high', category: 'supply-chain' },
  { id: 'AS-LIC-002', title: 'Dependency under a copyleft or source-available licence', severity: 'medium', confidence: 'medium', category: 'supply-chain' },
  { id: 'AS-LIC-003', title: 'Dependency licence is missing from the lockfile', severity: 'low', confidence: 'medium', category: 'supply-chain' },
  { id: 'AS-CI-001', title: 'pull_request_target workflow checks out the pull request head', severity: 'critical', confidence: 'high', category: 'security' },
  { id: 'AS-CI-002', title: 'Untrusted GitHub event text used inside a script', severity: 'high', confidence: 'high', category: 'security' },
  { id: 'AS-CI-003', title: 'Workflow grants write-all token permissions', severity: 'high', confidence: 'high', category: 'security' },
  { id: 'AS-CI-004', title: 'Workflow does not set token permissions', severity: 'medium', confidence: 'medium', category: 'security' },
  { id: 'AS-CI-005', title: 'Action pinned to a branch', severity: 'high', confidence: 'high', category: 'security' },
  { id: 'AS-CI-006', title: 'Action pinned to a tag, not a commit', severity: 'low', confidence: 'high', category: 'security' },
  { id: 'AS-CI-007', title: 'Reusable workflow receives every secret', severity: 'medium', confidence: 'high', category: 'security' },
  { id: 'AS-CI-008', title: 'Self-hosted runner on a pull request workflow', severity: 'medium', confidence: 'low', category: 'security' },
  { id: 'AS-CI-009', title: 'Remote script piped into a shell', severity: 'high', confidence: 'high', category: 'security' },
  { id: 'AS-CI-010', title: 'workflow_run workflow uses artifacts or code from the triggering run', severity: 'medium', confidence: 'medium', category: 'security' },
  { id: 'AS-CI-011', title: 'Dependency cache shared with an untrusted trigger', severity: 'medium', confidence: 'medium', category: 'security' },
  { id: 'AS-CI-012', title: 'Package publish without provenance', severity: 'medium', confidence: 'medium', category: 'security' },
  { id: 'AS-CI-013', title: 'Long-lived registry token used to publish', severity: 'low', confidence: 'medium', category: 'security' },
  { id: 'AS-CI-020', title: 'CI job image is not pinned', severity: 'medium', confidence: 'high', category: 'security' },
  { id: 'AS-CI-021', title: 'Secret set as a literal value in a CI file', severity: 'high', confidence: 'medium', category: 'security' },
  { id: 'AS-CI-022', title: 'Docker-in-Docker with a privileged or unencrypted daemon', severity: 'high', confidence: 'high', category: 'security' },
  { id: 'AS-DK-001', title: 'Dockerfile fetches a remote URL with ADD', severity: 'medium', confidence: 'high', category: 'security' },
  { id: 'AS-DK-002', title: 'Secret baked into the image through ENV or ARG', severity: 'high', confidence: 'medium', category: 'security' },
  { id: 'AS-DK-003', title: 'Dockerfile copies the whole build context without an ignore file', severity: 'medium', confidence: 'low', category: 'security' },
  { id: 'AS-DK-004', title: 'Dockerfile installs packages without pinned versions', severity: 'info', confidence: 'low', category: 'security' },
  { id: 'AS-DK-005', title: 'Dockerfile has no HEALTHCHECK', severity: 'info', confidence: 'low', category: 'security' },
  { id: 'AS-DK-006', title: 'CMD or ENTRYPOINT uses shell form', severity: 'info', confidence: 'medium', category: 'security' },
  { id: 'AS-DC-001', title: 'Compose service mounts the Docker socket', severity: 'high', confidence: 'high', category: 'security' },
  { id: 'AS-DC-002', title: 'Compose service shares the host network or process namespace', severity: 'medium', confidence: 'high', category: 'security' },
  { id: 'AS-DC-003', title: 'Database port published on every interface', severity: 'high', confidence: 'high', category: 'security' },
  { id: 'AS-DC-004', title: 'Compose service uses a default or empty database password', severity: 'high', confidence: 'high', category: 'security' },
];

export function catalogById(id: string): CatalogRule | undefined {
  const key = id.toUpperCase();
  return CATALOG.find((rule) => rule.id === key);
}
