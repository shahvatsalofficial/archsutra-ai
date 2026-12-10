// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah

import { createHash } from 'node:crypto';
import type { Pkg } from './intel-lockfiles.js';

export interface SbomInput {
  name: string;
  toolVersion: string;
  pkgs: readonly Pkg[];
  /** Fixed time keeps the output reproducible. */
  now: Date;
  /** Advisories the team suppressed, with the reason. Written as VEX analysis. */
  suppressed?: { id: string; purl: string; reason: string }[];
}

/** Stable id from content, shaped like a UUID. Same input, same serial number. */
function serial(seed: string): string {
  const h = createHash('sha256').update(seed).digest('hex');
  return `urn:uuid:${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

function unique(pkgs: readonly Pkg[]): Pkg[] {
  const seen = new Map<string, Pkg>();
  for (const p of pkgs) if (!seen.has(p.purl)) seen.set(p.purl, p);
  return [...seen.values()].sort((a, b) => a.purl.localeCompare(b.purl));
}

const SPDX_ID = /^[A-Za-z0-9.+-]+$/;

function licenceFields(l?: string): { cdx?: unknown; spdx: string } {
  if (!l) return { spdx: 'NOASSERTION' };
  if (SPDX_ID.test(l)) return { cdx: [{ license: { id: l } }], spdx: l };
  return { cdx: [{ expression: l }], spdx: l.length < 200 ? l : 'NOASSERTION' };
}

export function cycloneDx(input: SbomInput): Record<string, unknown> {
  const pkgs = unique(input.pkgs);
  const components = pkgs.map((p) => {
    const lic = licenceFields(p.licence);
    return { type: 'library', 'bom-ref': p.purl, name: p.name, version: p.version, purl: p.purl, ...(lic.cdx ? { licenses: lic.cdx } : {}) };
  });
  const vex = (input.suppressed ?? []).map((s) => ({
    id: s.id,
    source: { name: 'ArchSutra suppression' },
    analysis: { state: 'not_affected', detail: s.reason.slice(0, 500) },
    affects: [{ ref: s.purl }],
  }));
  return {
    bomFormat: 'CycloneDX',
    specVersion: '1.6',
    serialNumber: serial(`${input.name}|${pkgs.map((p) => p.purl).join('|')}`),
    version: 1,
    metadata: {
      timestamp: input.now.toISOString(),
      tools: { components: [{ type: 'application', name: 'archsutra-ai', version: input.toolVersion }] },
      component: { type: 'application', 'bom-ref': `app:${input.name}`, name: input.name },
    },
    components,
    dependencies: [{ ref: `app:${input.name}`, dependsOn: pkgs.filter((p) => p.direct).map((p) => p.purl) }],
    ...(vex.length ? { vulnerabilities: vex } : {}),
  };
}

export function spdx(input: SbomInput): Record<string, unknown> {
  const pkgs = unique(input.pkgs);
  const packages = pkgs.map((p, i) => ({
    name: p.name,
    SPDXID: `SPDXRef-Package-${i + 1}`,
    versionInfo: p.version,
    downloadLocation: 'NOASSERTION',
    filesAnalyzed: false,
    licenseConcluded: 'NOASSERTION',
    licenseDeclared: licenceFields(p.licence).spdx,
    copyrightText: 'NOASSERTION',
    externalRefs: [{ referenceCategory: 'PACKAGE-MANAGER', referenceType: 'purl', referenceLocator: p.purl }],
  }));
  return {
    spdxVersion: 'SPDX-2.3',
    dataLicense: 'CC0-1.0',
    SPDXID: 'SPDXRef-DOCUMENT',
    name: input.name,
    documentNamespace: `https://github.com/shahvatsalofficial/archsutra-ai/spdx/${encodeURIComponent(input.name)}-${serial(pkgs.map((p) => p.purl).join('|')).slice(9)}`,
    creationInfo: { created: input.now.toISOString().replace(/\.\d+Z$/, 'Z'), creators: [`Tool: archsutra-ai-${input.toolVersion}`] },
    packages,
    relationships: [
      ...packages.map((p) => ({ spdxElementId: 'SPDXRef-DOCUMENT', relationshipType: 'DESCRIBES', relatedSpdxElement: p.SPDXID })),
    ],
  };
}
