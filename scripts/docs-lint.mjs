// Fails when README or the docs drift from the code: version pins, commands, options and the rule catalog.
import { readFileSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => readFileSync(path.join(ROOT, f), 'utf8');
const { version } = JSON.parse(read('package.json'));

/** Pages that describe releases on purpose and may name old versions. */
const HISTORY = /(^|\/)(CHANGELOG\.md|09-compatibility-and-roadmap\.md|13-trust-and-assurance\.md|15-supply-chain-and-release\.md)$|docs\/(proof|compatibility|decisions)\//;

export function lint(files, help, ruleIds) {
  const commands = new Set([...help.matchAll(/^  ([a-z][a-z-]+)\s/gm)].map((m) => m[1]).concat('help', 'version'));
  const options = new Set([...help.matchAll(/--[a-z][a-z-]+/g)].map((m) => m[0]));
  const problems = [];
  for (const [file, text] of files) {
    text.split(/\r?\n/).forEach((line, i) => {
      const at = `${file}:${i + 1}`;
      if (!HISTORY.test(file)) {
        for (const m of line.matchAll(/archsutra-ai@(\d+\.\d+\.\d+)/g)) if (m[1] !== version) problems.push(`${at} pins archsutra-ai@${m[1]}; package.json is ${version}`);
      }
      if (!HISTORY.test(file)) {
        for (const m of line.matchAll(/(?<![-\w])(\d+) (?:audit )?rules\b/g)) if (Number(m[1]) >= 10 && Number(m[1]) !== ruleIds.length) problems.push(`${at} says ${m[1]} rules; the code has ${ruleIds.length}`);
      }
      // A command line is an invocation at the start of a code line, a YAML "run:", or inside backticks.
      for (const m of line.matchAll(/(?:^\s*|run:\s*|`)(?:npx (?:--yes )?archsutra-ai(?:@[\w.-]+)?|archsutra(?:-ai)?|node dist\/cli\.js) ([^`#|&;>]+)/g)) {
        const words = m[1].trim().split(/\s+/);
        if (/^[a-z][a-z-]+$/.test(words[0]) && !commands.has(words[0])) problems.push(`${at} unknown command "${words[0]}"`);
        for (const w of words) {
          const flag = /^(--[a-z][a-z_-]+)/.exec(w)?.[1];
          if (flag && !options.has(flag)) problems.push(`${at} unknown option ${flag}`);
        }
      }
    });
  }
  const catalog = files.find(([f]) => f.endsWith('12-rule-catalog.md'))?.[1] ?? '';
  for (const id of ruleIds) if (!catalog.includes(`| ${id} |`)) problems.push(`rule catalog lacks ${id}`);
  const claimed = /All (\d+) audit rules/.exec(catalog)?.[1];
  if (claimed && Number(claimed) !== ruleIds.length) problems.push(`rule catalog says ${claimed} rules; the code has ${ruleIds.length}`);
  return problems;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const walk = (dir) => readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${dir}/${e.name}`) : e.name.endsWith('.md') && !dir.includes('sample-report') ? [`${dir}/${e.name}`] : []));
  const names = ['README.md', 'llms.txt', ...walk('docs'), ...walk('skills')];
  const help = spawnSync(process.execPath, [path.join(ROOT, 'dist', 'cli.js'), '--help'], { encoding: 'utf8' }).stdout;
  const code = readdirSync(path.join(ROOT, 'src')).map((f) => read(`src/${f}`)).join('\n');
  const ruleIds = [...new Set(code.match(/AS-(?!E\d)[A-Z]+-\d{3}/g))].sort();
  const problems = lint(names.map((f) => [f, read(f)]), help, ruleIds);
  for (const p of problems) console.log(p);
  console.log(problems.length ? `docs-lint: ${problems.length} problem(s)` : `docs-lint: ${names.length} files agree with the code`);
  process.exitCode = problems.length ? 1 : 0;
}
