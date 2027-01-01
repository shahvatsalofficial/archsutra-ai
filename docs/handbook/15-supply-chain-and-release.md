# Supply chain and release

<!-- summary: How releases are built, signed and attested, how to verify them, and which supply-chain controls exist. -->

## Controls

| Control | Where | Status |
|---|---|---|
| Zero runtime dependencies | `package.json`; CI step `npm ls --omit=dev` | enforced in CI |
| Lockfile and clean installs | `package-lock.json`; CI uses `npm ci` | enforced |
| GitHub Actions pinned to commit SHAs | all files in `.github/workflows/` (version in a comment) | done |
| Least-privilege workflow permissions | `permissions: contents: read` by default; elevated only per job | done |
| Dependency updates | Dependabot (weekly, grouped, major TypeScript and Node typings bumps ignored) | configured |
| Static analysis | CodeQL (JavaScript/TypeScript) on push, PR and weekly | configured |
| Project health score | OpenSSF Scorecard workflow, results published | configured; no score yet |
| Developer Certificate of Origin | CI job `dco` on pull requests | configured |
| SBOM | CycloneDX JSON for production and full dependency sets, attached to each release | on release |
| Checksums | `SHA256SUMS` over the tarball and SBOMs | on release |
| Build provenance attestation | `actions/attest` signs the tarball with GitHub's Sigstore-based keyless signing | on release |
| Secret scanning | GitHub secret scanning and push protection (public repositories); our own audit finds no secrets in the tree | enabled by GitHub |
| Vulnerability reporting | GitHub private advisories; `security.txt` | configured |

## Release procedure

1. Run `npm run release:prepare X.Y.Z`. It updates `CHANGELOG.md`, `package.json`, `CITATION.cff`, `llms.txt` and the other pins. `node scripts/build-docs.mjs` reads the version from `package.json`.
2. Run `npm test`, `npm run verify`, `npm run mutation`, `npm run canary`, `node scripts/eval.mjs`, `node scripts/labeled-recall.mjs <workdir>`, `node scripts/bench.mjs`, `node scripts/build-docs.mjs`.
3. For a release candidate, run `npm run canary:run` (shallow-clones the 100 repos in `docs/proof/canary/repos.txt` and audits each). Compare the new findings digests with the previous release baseline using `node scripts/canary.mjs --compare old.json new.json`. Any unexpected delta blocks the release.
4. Commit with sign-off (`git commit -s`), push, wait for the CI matrix, Quality (including mutation and canary self-check), and CodeQL.
5. A merged version raise on green `main` is tagged by `auto-release.yml` after CI and `ci-gate` pass. A person may still push a tag. Either way the guard refuses a tag whose commit is not on `main`, whose CI or `ci-gate` is not green, or whose name differs from `package.json`.
6. The `Release` workflow runs the same guard and the tests again, then publishes the release with the tarball, `sbom-production.cdx.json`, `sbom-full.cdx.json`, `SHA256SUMS` and the attestation.
7. Verify (see below) and update `docs/handbook/13-trust-and-assurance.md`.

## Rollback

If a published version is wrong:

1. Do not delete the git tag or the npm version. Published versions stay forever.
2. Publish a fixed version as soon as it is ready.
3. Deprecate the bad npm version so installs warn:

```bash
npm deprecate archsutra-ai@X.Y.Z "Broken release. Use Y.Y.Z."
```

4. Open a GitHub Security Advisory when the break is a security issue.
5. Note the deprecate and the fixed version in `CHANGELOG.md` and the Trust centre.

## Verify a release

```bash
# download the release assets, then:
sha256sum -c SHA256SUMS
gh attestation verify archsutra-ai-X.Y.Z.tgz --repo shahvatsalofficial/archsutra-ai
```

A successful `gh attestation verify` proves the tarball was built by the repository's `Release` workflow at the tagged commit.

## Using the tool safely

- Prefer a pinned release, not the moving default branch.
  ```bash
  npx --yes archsutra-ai@0.1.3 audit . --output docs/architecture
  ```
  Use `@0.1.3` on Windows. `0.1.2` installs a command named `archsutra` only, so `npx archsutra-ai` fails there with `'archsutra' is not recognized`.
- The git tag `v0.1.2` is the attested GitHub release (tarball, SBOMs, checksums, 2 attestations). It does not contain the `archsutra-ai` bin. There is no `v0.1.3` tag. npm `0.1.3` reports `gitHead` `4a7ab2768c7875fedaeffcffcab18211789efd88`, which is not the commit that contains version `0.1.3` in git, and it has no npm provenance.
- A full commit SHA is still the tightest git pin: `npx github:shahvatsalofficial/archsutra-ai#<40-char sha> audit .`. Pin a commit at or after the Windows bin fix, not `v0.1.2`, if the command you run is `archsutra-ai`.
- `npx github:...` builds from source on your machine (`prepare` runs `tsc`); that requires the dev dependencies (TypeScript) to be installed during the build, which come from the lockfile.
- The release tarball can be inspected before running: `tar -tzf archsutra-ai-X.Y.Z.tgz`.

## Not yet done

| Item | Why |
|---|---|
| npm publish from GitHub Actions with provenance | `release.yml` runs `npm publish --provenance --access public` on a version tag. npm must have a trusted publisher for this repository and `release.yml`, or the step fails. `0.1.2` and `0.1.3` were laptop publishes and cannot be replaced |
| Signed git tags | Needs the maintainer's signing key |
| Reproducible build verification | The TypeScript build is deterministic in practice but not independently verified |
| SLSA level claim | `v0.1.2` has GitHub attestations. Scorecard Signed-Releases still scores 0. No SLSA level is claimed |
