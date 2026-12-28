import assert from 'node:assert/strict';
import * as fc from 'fast-check';
import path from 'node:path';
import { test } from 'node:test';
import { redact } from '../dist/redact.js';
import { safeJoin, compileGlob } from '../dist/fsutil.js';

const secret = 'AKIA' + 'QWERTYUIOPASDFGH';

test('fast-check: redaction never returns a planted access key', () => {
  fc.assert(
    fc.property(fc.string({ maxLength: 40 }), (padding) => {
      assert.equal(redact(`${padding}\n${secret}\n${padding}`).includes(secret), false);
    }),
    { numRuns: 40 },
  );
});

test('fast-check: safeJoin stays inside the root for relative segments', () => {
  const root = path.resolve('fixture-root');
  fc.assert(
    fc.property(fc.array(fc.stringMatching(/^[a-z0-9_-]{1,8}$/), { minLength: 1, maxLength: 4 }), (parts) => {
      const rel = parts.join('/');
      const abs = safeJoin(root, rel);
      assert.equal(abs.startsWith(root + path.sep) || abs === root, true);
      assert.equal(abs.includes('..'), false);
    }),
    { numRuns: 40 },
  );
  assert.throws(() => safeJoin(root, '../outside'));
});

test('fast-check: compileGlob matches a literal path fragment', () => {
  fc.assert(
    fc.property(fc.stringMatching(/^[a-z]{1,6}$/), (name) => {
      const g = compileGlob(`src/${name}.ts`);
      assert.equal(g.test(`src/${name}.ts`), true);
      assert.equal(g.test(`src/${name}.js`), false);
    }),
    { numRuns: 20 },
  );
});
