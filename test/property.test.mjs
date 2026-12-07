import assert from 'node:assert/strict';
import fc from 'fast-check';
import { test } from 'node:test';
import { redact } from '../dist/redact.js';

const secret = 'AKIA' + 'QWERTYUIOPASDFGH';

test('fast-check: redaction never returns a planted access key', () => {
  fc.assert(
    fc.property(fc.string({ maxLength: 40 }), (padding) => {
      assert.equal(redact(`${padding}\n${secret}\n${padding}`).includes(secret), false);
    }),
    { numRuns: 40 },
  );
});
