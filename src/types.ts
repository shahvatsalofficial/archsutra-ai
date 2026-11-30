export type Severity = 'critical' | 'high' | 'medium' | 'low' | 'info';
export type Confidence = 'high' | 'medium' | 'low';
export type EvidenceKind = 'observed' | 'inferred' | 'unknown';

export interface Evidence {
  path: string;
  startLine?: number;
  endLine?: number;
  kind: EvidenceKind;
  /** Redacted excerpt; never contains secret values. */
  excerpt?: string;
  /** Stable identity of this location across runs. */
  fingerprint?: string;
}

export interface Finding {
  id: string;
  rule: string;
  title: string;
  status: 'open';
  category: string;
  severity: Severity;
  confidence: Confidence;
  evidence: Evidence[];
  impact: string;
  whyItMatters: string;
  fix: string;
  verification: string;
  acceptanceCriteria: string;
  effort: 'S' | 'M' | 'L';
  ownerType: string;
  caveats: string;
  references: string[];
  cwe?: string;
  owasp?: string;
}

export interface SourceFile {
  rel: string;
  abs: string;
  size: number;
  ext: string;
}

export interface Corpus {
  root: string;
  files: SourceFile[];
  skipped: { ignoredDirs: number; tooLarge: number; binary: number; symlinks: number; overBudget: number; excluded: number };
  /** First skipped paths with the reason; counts in `skipped` are complete, this list is capped. */
  skippedPaths: { path: string; reason: string }[];
  /** Files scanned against files found, per top-level folder. */
  folders: { name: string; scanned: number; total: number }[];
  limits: { maxFiles: number; maxFileBytes: number; timeBudgetMs: number; maxTotalBytes: number };
  truncated: boolean;
}

export interface ModuleNode {
  name: string;
  files: number;
  lines: number;
  ecosystems: string[];
}

export interface ArchMap {
  root: string;
  generatedBy: string;
  ecosystems: string[];
  frameworks: string[];
  datastores: string[];
  infra: string[];
  entrypoints: string[];
  modules: ModuleNode[];
  edges: { from: string; to: string; count: number; example: Evidence }[];
  cycles: string[][];
  blindSpots: string[];
  coverage: { filesScanned: number; skipped: Corpus['skipped']; truncated: boolean; skippedPaths: Corpus['skippedPaths']; folders: Corpus['folders'] };
}

export interface ScoreEntry {
  category: string;
  rating: 'no findings' | 'adequate' | 'weak' | 'critical' | 'not assessed';
  basis: string;
  /** Rules of this category that ran. Zero means the rating says nothing. */
  rules: number;
  /** How much weight the rating can bear, from scan coverage and rule count. */
  confidence: 'low' | 'medium' | 'high' | 'none';
}

export interface SuppressedFinding extends Finding {
  reason: string;
}

export interface AuditResult {
  map: ArchMap;
  findings: Finding[];
  scorecard: ScoreEntry[];
  failedChecks: string[];
  suppressed: SuppressedFinding[];
}
