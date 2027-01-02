// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah
//
// data/faq.json is the one FAQ source. Home, README, llms files and question pages read it through here.

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

export const loadFaq = (root = ROOT) => JSON.parse(readFileSync(path.join(root, 'data', 'faq.json'), 'utf8'));

/** [question, answer] pairs, the shape the page builders already use. */
export const pairs = (faq) => faq.entries.map((e) => [e.question, e.answer]);

export const words = (text) => text.trim().split(/\s+/).filter(Boolean).length;

export const START = '<!-- faq:start -->';
export const END = '<!-- faq:end -->';

export function readmeBlock(faq) {
  return [START, '## FAQ', '', ...faq.entries.flatMap((e) => [`**${e.question}** ${e.answer}`, '']), END].join('\n');
}
