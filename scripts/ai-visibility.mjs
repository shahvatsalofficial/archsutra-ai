#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah
//
// Report only: ask fixed questions to a chat model and record whether this project is named.
// Needs AI_VISIBILITY_URL (an https chat-completions endpoint), AI_VISIBILITY_KEY and AI_VISIBILITY_MODEL.
// Without them the result is NOT_RUN. It never fails a build.

import { appendFileSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const MENTION = /arch\s?sutra/i;

export async function visibility({ env, questions, send = fetch }) {
  const { AI_VISIBILITY_URL: url, AI_VISIBILITY_KEY: key, AI_VISIBILITY_MODEL: model } = env;
  if (!url?.startsWith('https://') || !key || !model) return ['NOT_RUN: AI_VISIBILITY_URL, AI_VISIBILITY_KEY and AI_VISIBILITY_MODEL are not all set'];
  const out = [];
  for (const question of questions) {
    try {
      const res = await send(url, {
        method: 'POST',
        headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' },
        body: JSON.stringify({ model, messages: [{ role: 'user', content: question }] }),
        signal: AbortSignal.timeout(30_000),
      });
      const answer = res.ok ? (await res.json()).choices?.[0]?.message?.content : undefined;
      if (typeof answer !== 'string') out.push(`NOT_RUN (HTTP ${res.status}): ${question}`);
      else out.push(`${MENTION.test(answer) ? 'mentioned' : 'not mentioned'}: ${question}`);
    } catch (error) {
      out.push(`NOT_RUN (${error.name}): ${question}`);
    }
  }
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const questions = JSON.parse(readFileSync(new URL('../data/visibility-questions.json', import.meta.url), 'utf8'));
  const lines = await visibility({ env: process.env, questions });
  console.log(lines.join('\n'));
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## AI visibility\n\n${lines.map((l) => `- ${l}`).join('\n')}\n`);
}
