import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import path from 'node:path';

function walk(dir, acc = []) {
  for (const name of readdirSync(dir)) {
    const file = path.join(dir, name);
    if (statSync(file).isDirectory()) walk(file, acc);
    else acc.push(file);
  }
  return acc;
}

function digest(root) {
  const files = walk(root).sort();
  const hash = createHash('sha256');
  for (const file of files) {
    hash.update(path.relative(root, file).replaceAll('\\', '/'));
    hash.update(readFileSync(file));
  }
  return `${hash.digest('hex')} ${files.length}`;
}

function build() {
  rmSync('dist', { recursive: true, force: true });
  execFileSync(process.execPath, ['node_modules/typescript/bin/tsc', '-p', 'tsconfig.json'], { stdio: 'inherit' });
  return digest('dist');
}

const first = build();
const second = build();
if (first !== second) {
  console.error(`repeat-build mismatch\n${first}\n${second}`);
  process.exit(1);
}
console.log(`repeat-build ok ${first}`);
