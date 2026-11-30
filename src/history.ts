import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createInterface } from 'node:readline';
import { detectSecrets, excerpt } from './redact.js';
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
  for await (const line of createInterface({ input: git.stdout, crlfDelay: Infinity })) {
    if (line.startsWith('\u0001')) commit = line.slice(1);
    else if (line.startsWith('+++ ')) file = line.slice(4).replace(/^b\//, '');
    else if (line.startsWith('+') && line.length < 2000 && file && !/(^|\/)(node_modules|vendor)\//.test(file)) {
      const text = line.slice(1);
      for (const hit of detectSecrets(text)) {
        if (hit.kind === 'credential-assignment') continue;
        const key = createHash('sha256').update(`${file}\n${hit.kind}\n${text.trim()}`).digest('hex');
        if (seen.has(key)) continue;
        seen.add(key);
        found.push({ path: file, kind: 'observed', excerpt: `${hit.kind} (git history ${commit}): ${excerpt(text, 80)}` });
      }
    }
  }
  if ((await done) !== 0) throw new Error('--history needs git and a repository with at least one commit.');
  return found;
}
