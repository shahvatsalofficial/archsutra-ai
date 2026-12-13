# Add a rule in 30 minutes

<!-- summary: Short path from idea to a tested AS-* rule for first-time contributors. -->

Full detail: [Contributor guide §3](../handbook/10-contributor-guide.md). This page is the short path.

## Checklist

1. Pick an unused id `AS-<AREA>-<NNN>` (see `docs/handbook/12-rule-catalog.md`).
2. Add the check in `src/audit.ts` (or the pack module that owns that area). Fill every Finding field, including `caveats`.
3. Seed a true-positive under `fixtures/` and assert it; add one false-positive case.
4. Document the rule in `docs/handbook/12-rule-catalog.md`.
5. Run:

```bash
npm test
npm run build && node dist/cli.js rules test
```

6. Open a small PR. Sign off commits (`git commit -s`). Link a good-first-issue if one exists.

## Do not

- Add a runtime dependency.
- Commit realistic secrets (build them in the test at runtime).
- Claim precision you have not measured on real repos.
