// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah

/** Terminal escape sequences: OSC (title, hyperlinks) and CSI (colour, cursor), plus two-character escapes. */
const ESCAPES = /\u001B(?:\][^\u0007\u001B]*(?:\u0007|\u001B\\)?|\[[0-?]*[ -/]*[@-~]|[@-Z\\-_])/g;

/**
 * Characters a reader cannot see but a terminal or an editor acts on: C0 and C1 controls, bidirectional
 * overrides and isolates, zero-width characters, line and paragraph separators, and the byte-order mark.
 * Tab and newline are kept out of this set only by the callers that want them.
 */
const INVISIBLE = /[\u0000-\u001F\u007F-\u009F\u061C\u200B-\u200F\u2028-\u202E\u2060-\u2069\uFEFF]/g;

/** Remove escape sequences and invisible characters. Used on text taken from a scanned repository. */
export function stripUnsafe(text: string, replacement = ''): string {
  return text.replace(ESCAPES, '').replace(INVISIBLE, replacement);
}

/** A file name or path as shown in a report: NFC form, hostile characters turned into a visible question mark. */
export function displayPath(rel: string): string {
  return stripUnsafe(rel.normalize('NFC'), '?');
}

function escaped(text: string, special: ReadonlySet<string>): string {
  let out = '';
  for (const ch of text) out += special.has(ch) ? `\\${ch}` : ch;
  return out;
}

/** Inline code in Markdown that survives a backtick, a pipe or a newline in the text. */
export function mdCode(text: string): string {
  const clean = escaped(stripUnsafe(text, '?'), new Set(['\\', '|']));
  const longest = Math.max(0, ...(clean.match(/`+/g) ?? []).map((run) => run.length));
  const fence = '`'.repeat(longest + 1);
  const pad = clean.startsWith('`') || clean.endsWith('`') ? ' ' : '';
  return `${fence}${pad}${clean}${pad}${fence}`;
}

/** Plain text in a Markdown table cell. */
export function mdCell(text: string): string {
  return escaped(stripUnsafe(text, '?'), new Set(['\\', '|', '<', '>', '[', ']', '`', '*', '_']));
}
