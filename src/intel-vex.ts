// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah

import type { Match } from './intel-match.js';

export interface VexStatement {
  vulnerability: { name: string };
  products: { '@id': string }[];
  status: 'affected' | 'not_affected' | 'under_investigation';
  justification?: string;
  impact_statement?: string;
}

export interface OpenVexDoc {
  '@context': 'https://openvex.dev/ns/v0.2.0';
  '@id': string;
  author: string;
  timestamp: string;
  version: number;
  statements: VexStatement[];
}

/** Generate an OpenVEX 0.2.0 document from matched advisories and import reachability hints. */
export function buildOpenVex(
  projectName: string,
  matches: readonly Match[],
  hints: ReadonlyMap<string, 'imported' | 'not-seen' | 'unknown'>,
  now: Date = new Date(),
): OpenVexDoc {
  const statements: VexStatement[] = matches.map((m) => {
    const reach = hints.get(m.pkg.purl) ?? 'unknown';
    const vulnName = m.cves[0] ?? m.advisory.id;
    if (m.advisory.malicious || reach === 'imported') {
      return {
        vulnerability: { name: vulnName },
        products: [{ '@id': m.pkg.purl }],
        status: 'affected',
      };
    }
    if (reach === 'not-seen') {
      return {
        vulnerability: { name: vulnName },
        products: [{ '@id': m.pkg.purl }],
        status: 'not_affected',
        justification: 'vulnerable_code_not_in_execute_path',
        impact_statement: `Static import scan did not observe an import of ${m.pkg.name}; confirm transitive usage before closing.`,
      };
    }
    return {
      vulnerability: { name: vulnName },
      products: [{ '@id': m.pkg.purl }],
      status: 'under_investigation',
    };
  });

  return {
    '@context': 'https://openvex.dev/ns/v0.2.0',
    '@id': `https://archsutra.dev/vex/${encodeURIComponent(projectName)}/${now.getTime()}`,
    author: 'archsutra-ai',
    timestamp: now.toISOString(),
    version: 1,
    statements,
  };
}
