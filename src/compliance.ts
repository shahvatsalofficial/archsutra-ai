// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah

export type StaticScan = 'shown' | 'partial' | 'cannot';

export interface ControlRow {
  framework: string;
  control: string;
  staticScan: StaticScan;
  note: string;
}

/** Controls a repository scan cannot show. Printed even when there are zero findings. */
export const CANNOT_SHOW: readonly ControlRow[] = [
  { framework: 'SOC 2', control: 'CC6.1 physical access', staticScan: 'cannot', note: 'A static scan cannot see buildings, badges, or visitors.' },
  { framework: 'ISO 27001', control: 'A.7.1 physical security', staticScan: 'cannot', note: 'A static scan cannot see facilities.' },
  { framework: 'PCI DSS 4.0', control: 'Requirement 9 physical access', staticScan: 'cannot', note: 'A static scan cannot see cardholder areas.' },
  { framework: 'EU CRA', control: 'Market surveillance and product lifetime', staticScan: 'cannot', note: 'A static scan is not a conformity assessment.' },
  { framework: 'NIS2', control: 'Management body approval', staticScan: 'cannot', note: 'A static scan cannot see governance meetings.' },
  { framework: 'DORA', control: 'Board oversight of ICT risk', staticScan: 'cannot', note: 'A static scan cannot see the board.' },
  { framework: 'NIST SSDF', control: 'PW.1 personnel practices', staticScan: 'cannot', note: 'A static scan cannot see hiring or training.' },
  { framework: 'CIS', control: 'Control 1 inventory of enterprise assets', staticScan: 'partial', note: 'The repo inventory is not the enterprise asset inventory.' },
];

const RULE_NOTE: Record<string, { framework: string; control: string; staticScan: StaticScan }> = {
  'AS-SEC-001': { framework: 'OWASP ASVS', control: 'V2.10 secrets', staticScan: 'partial' },
  'AS-SEC-005': { framework: 'OWASP Top 10', control: 'A03 injection', staticScan: 'partial' },
  'AS-SEC-011': { framework: 'OWASP ASVS', control: 'V13 CORS', staticScan: 'shown' },
  'AS-TNT-001': { framework: 'CWE', control: 'CWE-74 injection', staticScan: 'partial' },
  'AS-WEB-001': { framework: 'OWASP ASVS', control: 'V3.4 cookie flags', staticScan: 'partial' },
  'AS-WEB-002': { framework: 'OWASP ASVS', control: 'V4.2 CSRF', staticScan: 'partial' },
  'AS-PRV-001': { framework: 'GDPR', control: 'Art. 5 data minimisation hint', staticScan: 'partial' },
};

export function controlForRule(rule: string): { framework: string; control: string; staticScan: StaticScan; note: string } {
  const known = RULE_NOTE[rule];
  if (known) return { ...known, note: 'Pattern evidence only. Not a certification.' };
  return { framework: 'CWE/OWASP', control: rule, staticScan: 'partial', note: 'Mapped as a hint. Not a certification.' };
}

export function complianceMarkdown(rules: string[]): string {
  const lines = ['# Compliance evidence', '', 'This is not a certification, an attestation, or legal advice.', '', '| Rule | Framework | Control | Static scan | Note |', '|---|---|---|---|---|'];
  for (const rule of rules) {
    const row = controlForRule(rule);
    lines.push(`| ${rule} | ${row.framework} | ${row.control} | ${row.staticScan} | ${row.note} |`);
  }
  lines.push('', '## Cannot be shown by a static scan', '', '| Framework | Control | Static scan | Note |', '|---|---|---|---|');
  for (const row of CANNOT_SHOW) lines.push(`| ${row.framework} | ${row.control} | ${row.staticScan} | ${row.note} |`);
  lines.push('');
  return lines.join('\n');
}
