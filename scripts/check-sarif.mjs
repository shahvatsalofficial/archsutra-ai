// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah
//
// Validate a SARIF file against the 2.1.0 schema stored in this repository (no network).
// Usage: node scripts/check-sarif.mjs <file.sarif>   Exit 0 valid, 1 invalid or unreadable.

import { readFileSync } from 'node:fs';
import Ajv from 'ajv';
import addFormats from 'ajv-formats';

const file = process.argv[2];
try {
  if (!file) throw new Error('usage: node scripts/check-sarif.mjs <file.sarif>');
  const schema = JSON.parse(readFileSync(new URL('../test/schemas/sarif-2.1.0.json', import.meta.url), 'utf8'));
  const ajv = new Ajv({ strict: false, allErrors: true });
  addFormats(ajv);
  const validate = ajv.compile(schema);
  if (!validate(JSON.parse(readFileSync(file, 'utf8')))) {
    throw new Error(ajv.errorsText(validate.errors, { separator: '\n' }));
  }
  console.log(`SARIF 2.1.0: ${file} is valid`);
} catch (e) {
  console.error(e.message);
  process.exit(1);
}
