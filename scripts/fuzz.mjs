// Feeds random and adversarial text to the functions that read untrusted repository content.
// Fails on a crash, a slow input (catastrophic regex backtracking) or a secret that survives redaction.
//   node scripts/fuzz.mjs [iterations] [seed]
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const dist = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const load = (f) => import(pathToFileURL(path.join(dist, f)).href);
const { detectSecrets, redact, excerpt } = await load('redact.js');
const { commentMask } = await load('heuristics.js');
const { compileGlob } = await load('fsutil.js');
const { EXTRA_RULES } = await load('rules-extra.js');
const { renderMarkdownHtml } = await load('html.js');

const iterations = Number(process.argv[2] ?? 4000);
let seed = Number(process.argv[3] ?? Date.now() % 2147483647) || 1;
console.log(`seed ${seed}, ${iterations} iterations`);
const rand = (n) => (seed = (seed * 48271) % 2147483647) % n;

const FRAGMENTS = ['password', 'token', 'secret', ' = ', ': ', '"', "'", '`', '${', '}', '(', ')', '[', ']', '\\', '/', '*', '**', '?', '.', '-', '_', ' ', '\t', '\n',
  'query(', 'execute(f"', 'SELECT ', ' FROM ', 'innerHTML', 'origin:', 'credentials:', 'jwt.decode(', 'req.query', 'fetch(', '<script>', 'javascript:', '](', '|', '#', '```', '/*', '*/', '"""',
  'AKIA', 'ghp_', 'sk-', 'eyJ', 'postgres://', '@', 'https://hooks.slack.com/services/', '\u0000', '‮', 'é', '漢', 'aaaaaaaaaaaaaaaa', '0123456789', 'ABCDEFGH'];
const text = () => {
  let out = '';
  const parts = 1 + rand(60);
  for (let i = 0; i < parts; i++) out += rand(10) === 0 ? FRAGMENTS[rand(FRAGMENTS.length)].repeat(1 + rand(80)) : FRAGMENTS[rand(FRAGMENTS.length)];
  return out.slice(0, 2000); // the scanner skips longer lines
};
// A value that must never survive redaction, assembled here so the repository holds no key-shaped literal.
const planted = ['AKIA', 'QWERTYUIOPASDFGH'].join('');

const SLOW_MS = 250;
let failures = 0;
function check(name, input, fn) {
  const start = process.hrtime.bigint();
  try {
    fn(input);
  } catch (e) {
    failures++;
    console.log(`CRASH ${name}: ${e.message}\n  ${JSON.stringify(input.slice(0, 200))}`);
    return;
  }
  const ms = Number(process.hrtime.bigint() - start) / 1e6;
  if (ms > SLOW_MS) {
    failures++;
    console.log(`SLOW ${name}: ${ms.toFixed(0)} ms\n  ${JSON.stringify(input.slice(0, 200))}`);
  }
}

for (let i = 0; i < iterations && failures < 10; i++) {
  const line = text();
  check('detectSecrets', line, detectSecrets);
  check('excerpt', line, excerpt);
  check('redact', `${line} ${planted} ${text()}`, (s) => {
    if (redact(s).includes(planted)) throw new Error('planted secret survived redaction');
  });
  check('commentMask', line, (s) => commentMask(s.split('\n'), ['.js', '.py', '.yml'][rand(3)]));
  check('rules', line, (s) => EXTRA_RULES.forEach((r) => r.re.test(s) && r.also?.(s)));
  check('glob', line.slice(0, 60).replace(/\n/g, ''), (s) => compileGlob(s).test('a/b/c.txt'));
  if (i % 20 === 0) check('markdown', `${line}\n${text()}`, (s) => {
    const html = renderMarkdownHtml(s, 'fuzz');
    if (/<a [^>]*href="\s*javascript:/i.test(html)) throw new Error('javascript: link');
  });
}
console.log(failures ? `fuzz: ${failures} failure(s)` : 'fuzz: no crash, no slow input, no leak');
process.exitCode = failures ? 1 : 0;
