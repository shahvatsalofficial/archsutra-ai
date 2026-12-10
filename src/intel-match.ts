// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah

import type { Advisory, IntelBundle } from './intel-bundle.js';
import type { Pkg } from './intel-lockfiles.js';
import { inRange, isParsable, minimalFix } from './intel-version.js';

export interface Match {
  pkg: Pkg;
  advisory: Advisory;
  fixed?: string;
  cves: string[];
  kev: boolean;
  epss?: number;
}

export interface MatchResult {
  matches: Match[];
  /** Packages whose version cannot be compared. They are not "clean". */
  unknown: Pkg[];
  checked: number;
}

function key(ecosystem: string, name: string): string {
  const n = ecosystem === 'PyPI' ? name.toLowerCase().replace(/[-_.]+/g, '-') : name;
  return `${ecosystem}\u0000${n}`;
}

export function matchPackages(pkgs: readonly Pkg[], bundle: IntelBundle): MatchResult {
  const index = new Map<string, Advisory[]>();
  for (const a of bundle.advisories) {
    const k = key(a.ecosystem, a.package);
    const list = index.get(k);
    if (list) list.push(a);
    else index.set(k, [a]);
  }
  const kev = new Set(bundle.kev);
  const matches: Match[] = [];
  const unknown: Pkg[] = [];
  let checked = 0;
  for (const pkg of pkgs) {
    if (!isParsable(pkg.version)) {
      unknown.push(pkg);
      continue;
    }
    checked++;
    for (const advisory of index.get(key(pkg.ecosystem, pkg.name)) ?? []) {
      const exact = advisory.versions?.includes(pkg.version) ?? false;
      if (!exact && !advisory.affected.some((r) => inRange(pkg.version, r))) continue;
      const cves = [advisory.id, ...(advisory.aliases ?? [])].filter((id) => /^CVE-\d{4}-\d+$/.test(id));
      const scores = cves.map((c) => bundle.epss[c]).filter((s): s is number => typeof s === 'number');
      matches.push({
        pkg,
        advisory,
        fixed: minimalFix(pkg.version, advisory.affected),
        cves,
        kev: cves.some((c) => kev.has(c)),
        epss: scores.length ? Math.max(...scores) : undefined,
      });
    }
  }
  matches.sort((a, b) => Number(b.kev) - Number(a.kev) || (b.epss ?? 0) - (a.epss ?? 0) || a.pkg.name.localeCompare(b.pkg.name));
  return { matches, unknown, checked };
}
