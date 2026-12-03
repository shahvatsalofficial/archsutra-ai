import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { detectSecrets, excerpt, looksLikeRealKey } from './redact.js';
import type { Evidence } from './types.js';

export const DEFAULT_HISTORY_LIMIT = 1000;

/**
 * Secrets in lines that were ever added, read from local git. No network. The generic name=value guess
 * is left out: over a whole history it is mostly noise. Each value is reported once per file.
 */
export async function scanHistory(root: string, limit = DEFAULT_HISTORY_LIMIT): Promise<Evidence[]> {
  const git = spawn('git', ['-C', root, 'log', '--all', '-p', '-U0', '--no-color', '--no-ext-diff', '--no-textconv', `--max-count=${limit}`, '--format=%x01%h %as', '--relative', '--', '.'], { stdio: ['ignore', 'pipe', 'ignore'] });
  const done = new Promise<number>((resolve) => {
    git.on('error', () => resolve(-1));
    git.on('close', (code) => resolve(code ?? -1));
  });
  const found: Evidence[] = [];
  const seen = new Set<string>();
  let commit = '';
  let file = '';
  // A private-key header waits for the following line, which decides whether key material is there.
  let header: { text: string; add: () => void } | undefined;
  for await (const line of createInterface({ input: git.stdout, crlfDelay: Infinity })) {
    if (header) {
      if (looksLikeRealKey([header.text, line.startsWith('+') ? line.slice(1) : ''], 0)) header.add();
      header = undefined;
    }
    if (line.startsWith('\u0001')) commit = line.slice(1);
    else if (line.startsWith('+++ ')) file = line.slice(4).replace(/^b\//, '');
    else if (line.startsWith('+') && line.length < 2000 && file && !/(^|\/)(node_modules|vendor)\//.test(file)) {
      const text = line.slice(1);
      for (const hit of detectSecrets(text)) {
        if (hit.kind === 'credential-assignment') continue;
        const key = `${file}\n${hit.kind}\n${text.trim()}`; // in memory only, never written
        if (seen.has(key)) continue;
        seen.add(key);
        const evidence: Evidence = { path: file, kind: 'observed', excerpt: `${hit.kind} (git history ${commit}): ${excerpt(text, 80)}` };
        if (hit.kind === 'private-key') header = { text, add: () => found.push(evidence) };
        else found.push(evidence);
      }
    }
  }
  if ((await done) !== 0) throw new Error('--history needs git and a repository with at least one commit.');
  return found;
}
