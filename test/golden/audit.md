# Architecture Audit Report

> Generated <stamp>

## Summary

- Files scanned: 2
- Stack observed: JavaScript
- Findings: 3 (critical 0, high 1, medium 2, low 0, info 0)

## Scorecard

| Category | Rating | Confidence | Basis |
|---|---|---|---|
| Security | weak | low | 1 finding(s): 0 critical, 1 high, 0 medium, 0 low. 73 rule(s), 100% of listed files scanned. Absence of findings is not proof of quality. |
| Maintainability | adequate | low | 1 finding(s): 0 critical, 0 high, 1 medium, 0 low. 9 rule(s), 100% of listed files scanned. Absence of findings is not proof of quality. |
| Operability | adequate | low | 1 finding(s): 0 critical, 0 high, 1 medium, 0 low. 2 rule(s), 100% of listed files scanned. Absence of findings is not proof of quality. |
| Supply chain | no findings | low | 0 finding(s): 0 critical, 0 high, 0 medium, 0 low. 6 rule(s), 100% of listed files scanned. Absence of findings is not proof of quality. |
| Developer experience | no findings | low | 0 finding(s): 0 critical, 0 high, 0 medium, 0 low. 2 rule(s), 100% of listed files scanned. Absence of findings is not proof of quality. |
| Reliability | weak | low | No CI config found. Runtime reliability is still not measured. |
| Performance | not assessed | none | Needs runtime, load, data or billing evidence the static scan cannot observe. Use the architecture-audit skill; see the roadmap in docs/handbook/09-compatibility-and-roadmap.md. |
| Scalability | not assessed | none | Needs runtime, load, data or billing evidence the static scan cannot observe. Use the architecture-audit skill; see the roadmap in docs/handbook/09-compatibility-and-roadmap.md. |
| Data integrity | not assessed | none | Needs runtime, load, data or billing evidence the static scan cannot observe. Use the architecture-audit skill; see the roadmap in docs/handbook/09-compatibility-and-roadmap.md. |
| Cost | not assessed | none | Needs runtime, load, data or billing evidence the static scan cannot observe. Use the architecture-audit skill; see the roadmap in docs/handbook/09-compatibility-and-roadmap.md. |

## Findings

### AS-SEC-004#001 - Dynamic code or shell execution

| Severity | Confidence | Category | Effort | Owner |
|---|---|---|---|---|
| high | medium | security | M | application developer |

**Classification:** CWE-95, OWASP A03:2021

**Evidence**
- [observed] `src/a.js:1` - `eval(userInput);`

**Impact:** If any input reaches these calls, an attacker can execute arbitrary code or commands.

**Why it matters:** Injection (OWASP A03) frequently starts at eval/exec style sinks.

**Fix:** Replace with a safe API (argument arrays, parsers, allowlists). Never build commands or code from strings that include external input.

**Verify:** Trace data flow into each call; add a unit test with hostile input.

**Acceptance:** No eval/Function/shell-string execution remains, or each remaining use is documented with a proven constant input.

**Caveats / false-positive notes:** Pattern match only. The call may only receive constants; confirm by data-flow review.

**References:** https://owasp.org/Top10/

### AS-OPS-001#001 - No CI pipeline configuration found

| Severity | Confidence | Category | Effort | Owner |
|---|---|---|---|---|
| medium | medium | operability | S | DevOps |

**Evidence**
- [unknown] `.` - `No GitHub Actions, GitLab CI, Azure Pipelines, Jenkins or CircleCI files found`

**Impact:** Regressions and architecture drift are not caught automatically.

**Why it matters:** Automated gates are the cheapest enforcement of architectural rules.

**Fix:** Add CI that builds, tests, lints and runs dependency/secret scans on every pull request.

**Verify:** Open a PR and confirm the pipeline runs.

**Acceptance:** A required status check runs build + tests on every PR.

**Caveats / false-positive notes:** CI may live outside this repository.

### AS-OPS-002#001 - No test files found

| Severity | Confidence | Category | Effort | Owner |
|---|---|---|---|---|
| medium | medium | maintainability | L | application developer |

**Evidence**
- [unknown] `.` - `No test/, tests/, __tests__, *.test.*, *.spec.* or *_test.* files found`

**Impact:** Refactoring and modernization are high-risk without a safety net.

**Why it matters:** Tests are the precondition for safe evolution.

**Fix:** Add characterization tests around critical paths before changing them.

**Verify:** Run the suite in CI and track coverage trend.

**Acceptance:** Critical user journeys have automated tests that run in CI.

**Caveats / false-positive notes:** Tests may live in another repository.


## Agent tasks

Copy one block into Claude Code, Cursor, or GitHub Copilot. Re-run the validation command after the edit. Nothing is uploaded.

### AS-SEC-004#001

- **Rule:** AS-SEC-004
- **Goal:** Replace with a safe API (argument arrays, parsers, allowlists). Never build commands or code from strings that include external input.
- **Files:** `src/a.js`
- **Validation:** `archsutra audit . --fail-on high`

**Constraints**
- No eval/Function/shell-string execution remains, or each remaining use is documented with a proven constant input.
- Pattern match only. The call may only receive constants; confirm by data-flow review.
- severity=high
- confidence=medium
- verify note: Trace data flow into each call; add a unit test with hostile input.

### AS-OPS-001#001

- **Rule:** AS-OPS-001
- **Goal:** Add CI that builds, tests, lints and runs dependency/secret scans on every pull request.
- **Files:** `.`
- **Validation:** `archsutra audit . --fail-on high`

**Constraints**
- A required status check runs build + tests on every PR.
- CI may live outside this repository.
- severity=medium
- confidence=medium
- verify note: Open a PR and confirm the pipeline runs.

### AS-OPS-002#001

- **Rule:** AS-OPS-002
- **Goal:** Add characterization tests around critical paths before changing them.
- **Files:** `.`
- **Validation:** `archsutra audit . --fail-on high`

**Constraints**
- Critical user journeys have automated tests that run in CI.
- Tests may live in another repository.
- severity=medium
- confidence=medium
- verify note: Run the suite in CI and track coverage trend.

## Scope and blind spots

- Runtime behaviour, deployed topology, and data volumes are not observable from source alone.
- Dependency edges are module-level. JS/TS uses relative imports and .archsutra/config.json aliases. Python uses the top package name. Go, Java, Kotlin, C#, Rust, PHP, Ruby, Swift, and Dart match an import or require line to a module path. Dynamic imports and dependency injection may be missed.

Skipped: {"ignoredDirs":0,"tooLarge":0,"binary":0,"symlinks":0,"overBudget":0,"excluded":0}
