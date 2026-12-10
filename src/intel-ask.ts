// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah

import type { Finding } from './types.js';
import type { Pkg } from './intel-lockfiles.js';
import type { StackItem } from './intel-inventory.js';

export interface AskContext {
  findings: readonly Finding[];
  pkgs: readonly Pkg[];
  stack: readonly StackItem[];
}

export interface AskAnswer {
  question: string;
  matchedFindings: { rule: string; severity: string; title: string; path?: string }[];
  matchedPackages: { ecosystem: string; name: string; version: string; licence?: string }[];
  matchedStack: { product: string; version: string; path: string }[];
  summary: string;
}

/** Offline deterministic query over local audit findings, lockfiles, and stack inventory. */
export function answerQuestion(question: string, ctx: AskContext): AskAnswer {
  const terms = question
    .toLowerCase()
    .split(/[^a-z0-9._-]+/)
    .filter((t) => t.length >= 2 && !['the', 'and', 'for', 'are', 'any', 'what', 'which', 'have', 'with', 'our', 'this', 'does', 'show', 'list', 'all'].includes(t));

  const matches = (haystack: string): boolean => {
    if (!terms.length) return true;
    const h = haystack.toLowerCase();
    return terms.some((t) => h.includes(t));
  };

  const matchedFindings = ctx.findings
    .filter((f) => matches(`${f.rule} ${f.title} ${f.category} ${f.severity} ${f.evidence.map((e) => `${e.path} ${e.excerpt}`).join(' ')}`))
    .slice(0, 25)
    .map((f) => ({ rule: f.rule, severity: f.severity, title: f.title, path: f.evidence[0]?.path }));

  const matchedPackages = ctx.pkgs
    .filter((p) => matches(`${p.ecosystem} ${p.name} ${p.version} ${p.licence ?? ''}`))
    .slice(0, 25)
    .map((p) => ({ ecosystem: p.ecosystem, name: p.name, version: p.version, licence: p.licence }));

  const matchedStack = ctx.stack
    .filter((s) => matches(`${s.product} ${s.version} ${s.kind} ${s.path}`))
    .slice(0, 25)
    .map((s) => ({ product: s.product, version: s.version, path: s.path }));

  const summary = `Matched ${matchedFindings.length} finding(s), ${matchedPackages.length} package(s), and ${matchedStack.length} stack item(s) offline.`;
  return { question, matchedFindings, matchedPackages, matchedStack, summary };
}
