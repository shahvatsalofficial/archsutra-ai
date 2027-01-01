// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah
//
// Run each installer against the package packed from this checkout.
// Windows: install.ps1 and install.cmd. Elsewhere: install.sh.

import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const win = process.platform === 'win32';
const work = mkdtempSync(path.join(os.tmpdir(), 'as-install-'));

function run(command, args, cwd, env = process.env) {
  const res = spawnSync(command, args, { cwd, env, encoding: 'utf8', timeout: 180_000 });
  if (res.status !== 0) throw new Error(`${command} ${args.join(' ')} failed (${res.status}):\n${res.stdout}\n${res.stderr ?? res.error}`);
}

try {
  // Separate arguments: Node quotes each one for cmd.exe only when it needs it.
  if (win) run('cmd.exe', ['/d', '/c', 'npm', 'pack', '--pack-destination', work], root);
  else run('npm', ['pack', '--pack-destination', work], root);
  const tarball = path.join(work, readdirSync(work).find((f) => f.endsWith('.tgz')));
  // A relative path inside each project: npx mishandles some absolute Windows paths.
  const env = { ...process.env, ARCHSUTRA_PACKAGE: win ? '.\\pkg.tgz' : './pkg.tgz' };
  const script = (name) => path.join(root, 'install', name);
  const installers = win
    ? [['powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script('install.ps1'), '-HostName', 'claude']],
      ['cmd.exe', ['/d', '/c', script('install.cmd'), 'claude']]]
    : [['sh', [script('install.sh'), 'claude']]];
  for (const [command, args] of installers) {
    const project = mkdtempSync(path.join(work, 'project-'));
    copyFileSync(tarball, path.join(project, 'pkg.tgz'));
    console.log(`running ${command}`);
    run(command, args, project, env);
    if (!existsSync(path.join(project, '.claude'))) throw new Error(`${args.at(-2)} installed nothing into ${project}`);
    console.log(`installer ok: ${command}`);
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  rmSync(work, { recursive: true, force: true });
}
