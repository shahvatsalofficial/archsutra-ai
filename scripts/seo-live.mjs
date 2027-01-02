#!/usr/bin/env node
// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah
//
// Report only, live site: tell IndexNow which pages exist and ask PageSpeed Insights (Lighthouse) for scores.
// Runs on a schedule, never on a pull request. Anything it cannot measure is NOT_RUN.

import { appendFileSync, readFileSync, readdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const HOST = 'shahvatsalofficial.github.io';
const BASE = `https://${HOST}/archsutra-ai`;

const SAFE_KEY = /^[0-9a-f]{32}$/;
function safeUrl(url) {
  if (typeof url !== 'string') return null;
  if (url === BASE || url === `${BASE}/` || url.startsWith(`${BASE}/`)) return url;
  return null;
}

export async function seoLive(send, urls, key = '') {
  const out = [];
  const safeKey = SAFE_KEY.test(key) ? key : '';
  const safeUrls = urls.map(safeUrl).filter(Boolean);
  if (!safeUrls.length) return ['IndexNow: NOT_RUN (no safe sitemap URL)', 'Lighthouse: NOT_RUN (no safe sitemap URL)'];
  try {
    const res = await send('https://api.indexnow.org/indexnow', {
      method: 'POST',
      headers: { 'content-type': 'application/json; charset=utf-8' },
      body: JSON.stringify({ host: HOST, key: safeKey, keyLocation: `${BASE}/${safeKey}.txt`, urlList: safeUrls }),
      signal: AbortSignal.timeout(30_000),
    });
    out.push(`IndexNow: HTTP ${res.status}`);
  } catch (error) {
    out.push(`IndexNow: NOT_RUN (${error.message})`);
  }
  for (const url of safeUrls.slice(0, 1)) {
    try {
      const api = new URL('https://www.googleapis.com/pagespeedonline/v5/runPagespeed');
      api.searchParams.set('url', url);
      for (const c of ['performance', 'seo', 'accessibility']) api.searchParams.append('category', c);
      const res = await send(api, { signal: AbortSignal.timeout(90_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const { categories } = (await res.json()).lighthouseResult;
      out.push(`Lighthouse ${url}: ${Object.entries(categories).map(([name, c]) => `${name} ${Math.round(c.score * 100)}`).join(', ')}`);
    } catch (error) {
      out.push(`Lighthouse ${url}: NOT_RUN (${error.message})`);
    }
  }
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const docs = new URL('../docs/', import.meta.url);
  const urls = [...readFileSync(new URL('sitemap.xml', docs), 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  const key = readdirSync(docs).find((f) => /^[0-9a-f]{32}\.txt$/.test(f))?.slice(0, 32) ?? '';
  const lines = await seoLive(fetch, urls, key);
  console.log(lines.join('\n'));
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, '## Live SEO\n\nSee the job log. This report never fails the workflow.\n');
}
