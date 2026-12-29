import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compareFloor, extractResult, loadFloor, ratchet, round1 } from '../scripts/scorecard-floor.mjs';

test('extracts OpenSSF JSON (api.securityscorecards.dev shape)', () => {
  const r = extractResult({
    date: '2026-12-13T17:17:56Z',
    repo: { name: 'github.com/shahvatsalofficial/archsutra-ai', commit: '79100687' },
    score: 7.2,
    checks: [
      { name: 'Pinned-Dependencies', score: 9 },
      { name: 'Fuzzing', score: 0 },
    ],
  });
  assert.equal(r.score, 7.2);
  assert.equal(r.checks['Pinned-Dependencies'], 9);
  assert.equal(r.commit, '79100687');
});

test('extracts Scorecard SARIF properties.scorecard', () => {
  const r = extractResult({
    runs: [{
      properties: {
        scorecard: {
          score: 7.2,
          commit: 'abc',
          date: '2026-12-13',
          checks: [{ name: 'License', score: 10 }],
        },
      },
      results: [{
        ruleId: 'Token-Permissions',
        properties: { score: 10 },
      }],
    }],
  });
  assert.equal(r.score, 7.2);
  assert.equal(r.checks.License, 10);
  assert.equal(r.checks['Token-Permissions'], 10);
});

test('fails overall or check drop; notices a rise; missing check fails', () => {
  const floor = { minScore: 7.2, checks: { License: 10, Fuzzing: 0 } };
  const drop = compareFloor(floor, { score: 7.1, checks: { License: 10, Fuzzing: 0 } });
  assert.deepEqual(drop.problems, ['overall 7.1 is below floor 7.2']);
  const checkDrop = compareFloor(floor, { score: 7.2, checks: { License: 9, Fuzzing: 0 } });
  assert.deepEqual(checkDrop.problems, ['check License 9 is below floor 10']);
  const rise = compareFloor(floor, { score: 7.5, checks: { License: 10, Fuzzing: 3 } });
  assert.equal(rise.problems.length, 0);
  assert.ok(rise.notices.some((n) => n.includes('overall 7.5')));
  assert.ok(rise.notices.some((n) => n.includes('Fuzzing')));
  const missing = compareFloor(floor, { score: 7.2, checks: { License: 10 } });
  assert.deepEqual(missing.problems, ['check Fuzzing missing from result (floor 0)']);
});

test('committed floor rounds to one decimal and lists 18 checks', () => {
  const floor = loadFloor();
  // Lowest values the floor may ever hold. Raise these with the floor; do not lower them.
  assert.ok(round1(floor.minScore) >= 7.5);
  for (const [name, min] of Object.entries({ 'Code-Review': 2, Contributors: 10, SAST: 10, 'Signed-Releases': 10, 'Token-Permissions': 10, 'Branch-Protection': 3 })) assert.ok(floor.checks[name] >= min, `${name} floor was lowered`);
  assert.equal(Object.keys(floor.checks).length, 18);
});

test('ratchet only raises', () => {
  const floor = { minScore: 7.5, commit: 'a', date: 'd', checks: { SAST: 10, Fuzzing: 0 } };
  const next = ratchet(floor, { score: 7.4, commit: 'b', date: 'e', checks: { SAST: 9, Fuzzing: 3 } });
  assert.deepEqual(next, { minScore: 7.5, commit: 'a', date: 'd', checks: { SAST: 10, Fuzzing: 3 } });
});
