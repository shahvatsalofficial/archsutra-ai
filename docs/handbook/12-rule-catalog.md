# Audit rule catalog

<!-- summary: All 101 audit rules: what each detects, severity, confidence, false-positive notes and how to fix. -->

Severity and confidence are the defaults emitted by the rule. IDs are stable; the `#NNN` suffix counts findings within one rule. Each evidence location also carries a `fingerprint` that survives line moves.

| Rule | Title | Severity | Confidence | Category |
|---|---|---|---|---|
| AS-SEC-001 | Possible hard-coded credential | critical | medium | security |
| AS-SEC-002 | Private key material committed | critical | high | security |
| AS-SEC-003 | Environment file present in repository tree | high | medium | security |
| AS-SEC-004 | Dynamic code or shell execution | high | medium | security |
| AS-SEC-005 | SQL built by string concatenation or interpolation | high | medium | security |
| AS-SEC-006 | TLS certificate verification disabled | high | high | security |
| AS-SEC-007 | Unsafe deserialization (Python) | high | medium | security |
| AS-SEC-008 | Weak hash algorithm (MD5 or SHA-1) | medium | low | security |
| AS-SEC-009 | Non-cryptographic randomness for a secret value | medium | medium | security |
| AS-SEC-010 | HTML built from a variable | medium | low | security |
| AS-SEC-011 | Any origin allowed with credentials | high | medium | security |
| AS-SEC-012 | Token signature check disabled | high | high | security |
| AS-SEC-013 | File path taken from the request | high | medium | security |
| AS-SEC-014 | Outbound URL taken from the request | high | medium | security |
| AS-SEC-015 | XML external entities resolved | high | medium | security |
| AS-SEC-016 | OS command built from input | high | medium | security |
| AS-SEC-017 | Weak cipher mode | medium | medium | security |
| AS-IAC-001 | Over-permissive infrastructure configuration | medium | medium | infrastructure |
| AS-ARC-001 | Circular dependency between modules | medium | high | architecture |
| AS-ARC-002 | Lower layer depends on a higher layer | medium | medium | architecture |
| AS-ARC-003 | Very large source files | low | medium | maintainability |
| AS-OPS-001 | No CI pipeline configuration found | medium | medium | operability |
| AS-OPS-002 | No test files found | medium | medium | maintainability |
| AS-OPS-003 | Container runs as root | medium | high | security |
| AS-SUP-001 | Dependency manifest without lockfile | medium | high | supply-chain |
| AS-SUP-002 | Unpinned dependency ranges (`latest`, `*`) | medium | high | supply-chain |
| AS-SUP-003 | Container base image not pinned | low | medium | supply-chain |
| AS-AI-001 | LLM call co-located with dynamic code execution | info | low | ai-security |
| AS-DOC-001 | No README at repository root | low | high | developer-experience |
| AS-DOC-002 | No architecture decision records (only if more than 200 source files) | info | medium | governance |
| AS-SUP-004 | Dependency fetched without integrity or from a non-registry source | medium | high | supply-chain |
| AS-SUP-005 | Dependencies run install scripts | info | high | supply-chain |
| AS-SUP-006 | Dependency name is one edit away from a popular package | low | low | supply-chain |
| AS-INT-001 | Dependency has a known vulnerability | varies by advisory | high | supply-chain |
| AS-INT-002 | Dependency is a known malicious package | critical | high | supply-chain |
| AS-INT-003 | Intel bundle unusable, unsigned or out of date | info | high | supply-chain |
| AS-INT-004 | Dependencies that could not be matched against advisories | info | high | supply-chain |
| AS-EOL-001 | Runtime, database or base image is past end-of-life | varies | high | supply-chain |
| AS-EOL-002 | Support ends within 180 days | low | high | supply-chain |
| AS-EOL-003 | Declared minimum version is past end-of-life | info | medium | supply-chain |
| AS-LIC-001 | Dependency licence is denied by policy | high | high | supply-chain |
| AS-LIC-002 | Dependency under a copyleft or source-available licence | medium | medium | supply-chain |
| AS-LIC-003 | Dependency licence is missing from the lockfile | low | medium | supply-chain |
| AS-CI-001 | pull_request_target workflow checks out the pull request head | critical | high | security |
| AS-CI-002 | Untrusted GitHub event text used inside a script | high | high | security |
| AS-CI-003 | Workflow grants write-all token permissions | high | high | security |
| AS-CI-004 | Workflow does not set token permissions | medium | medium | security |
| AS-CI-005 | Action pinned to a branch | high | high | security |
| AS-CI-006 | Action pinned to a tag, not a commit | low | high | security |
| AS-CI-007 | Reusable workflow receives every secret | medium | high | security |
| AS-CI-008 | Self-hosted runner on a pull request workflow | medium | low | security |
| AS-CI-009 | Remote script piped into a shell | high | high | security |
| AS-CI-010 | workflow_run workflow uses artifacts or code from the triggering run | medium | medium | security |
| AS-CI-011 | Dependency cache shared with an untrusted trigger | medium | medium | security |
| AS-CI-012 | Package publish without provenance | medium | medium | security |
| AS-CI-013 | Long-lived registry token used to publish | low | medium | security |
| AS-CI-020 | CI job image is not pinned | medium | high | security |
| AS-CI-021 | Secret set as a literal value in a CI file | high | medium | security |
| AS-CI-022 | Docker-in-Docker with a privileged or unencrypted daemon | high | high | security |
| AS-DK-001 | Dockerfile fetches a remote URL with ADD | medium | high | security |
| AS-DK-002 | Secret baked into the image through ENV or ARG | high | medium | security |
| AS-DK-003 | Dockerfile copies the whole build context without an ignore file | medium | low | security |
| AS-DK-004 | Dockerfile installs packages without pinned versions | info | low | security |
| AS-DK-005 | Dockerfile has no HEALTHCHECK | info | low | security |
| AS-DK-006 | CMD or ENTRYPOINT uses shell form | info | medium | security |
| AS-DC-001 | Compose service mounts the Docker socket | high | high | security |
| AS-DC-002 | Compose service shares the host network or process namespace | medium | high | security |
| AS-DC-003 | Database port published on every interface | high | high | security |
| AS-DC-004 | Compose service uses a default or empty database password | high | high | security |
| AS-SEC-018 | Provider API token detected (v2 pattern) | critical | high | security |
| AS-DB-001 | Database connection disables TLS | high | high | security |
| AS-DB-002 | Database or cache config disables authentication or binds all interfaces | high | high | security |
| AS-DB-003 | PostgreSQL pg_hba.conf allows trust or md5 authentication | high | high | security |
| AS-DB-004 | Managed database is publicly accessible | high | high | security |
| AS-DB-005 | Database storage encryption is disabled | medium | high | security |
| AS-DB-006 | Database automated backups are disabled | medium | high | security |
| AS-DB-007 | Database connection URI contains inline password | critical | high | security |
| AS-DB-008 | Streaming, graph or vector database disables access control | high | high | security |
| AS-CLD-001 | Cloud IAM policy grants wildcard action or resource | high | high | infrastructure |
| AS-CLD-002 | Cloud object storage allows public access | high | high | infrastructure |
| AS-CLD-003 | Cloud firewall opens sensitive port to 0.0.0.0/0 | high | high | infrastructure |
| AS-CLD-004 | Kubernetes workload runs privileged, as root or on host namespace | high | high | infrastructure |
| AS-CLD-005 | Kubernetes workload mounts host docker.sock or sensitive hostPath | high | high | infrastructure |
| AS-CLD-006 | Cloud storage or transport disables encryption or HTTPS | medium | high | infrastructure |
| AS-CLD-007 | EC2 instance metadata service allows IMDSv1 | medium | high | infrastructure |
| AS-CLD-008 | Cloud audit logging is disabled | medium | high | infrastructure |
| AS-AGT-001 | Hidden unicode in an agent rule, skill, or MCP file | high | high | ai-security |
| AS-AGT-002 | MCP config allows every tool | high | medium | ai-security |
| AS-WEB-001 | Cookie flag httpOnly is false | medium | medium | security |
| AS-WEB-002 | CSRF protection is disabled | high | medium | security |
| AS-WEB-003 | Redirect target is taken from the request | high | medium | security |
| AS-WEB-004 | GraphQL introspection is enabled | low | medium | security |
| AS-PRV-001 | A log call mentions email, ssn, or password | medium | low | security |
| AS-MOB-001 | Android backup is allowed | medium | high | security |
| AS-MOB-002 | Electron nodeIntegration is true | high | high | security |
| AS-MOB-003 | Firebase rules allow read and write | high | high | security |
| AS-TNT-001 | Intra-file source and sink share a name | high | low | security |
| AS-FIT-001 | Config boundary is crossed | medium | medium | architecture |
| AS-FIT-002 | Module cycles exceed the fitness budget | medium | high | architecture |
| AS-FIT-003 | Custom literal rule matched | low | high | architecture |
| AS-PLG-001 | Signed local plugin rule matched | low | low | architecture |

These are architecture rules as code: each has an id, a severity and a test.

## Details

### AS-SEC-001 Possible hard-coded credential
- **Detects:** more than 60 provider formats (cloud, source hosting, payments, messaging, package registries, AI and SaaS tokens, JWTs), database connection strings with a password, filled-in `.npmrc`, `.pypirc`, `.netrc` and `.git-credentials` files, and quoted `password|secret|api_key|token|access_key` assignments of 8+ characters. With `--history`, provider formats and connection strings in every line ever added to local git. The full list is in `src/secret-patterns.ts`.
- **Where:** provider formats and connection strings are reported in code, comments, tests and docs. The generic assignment guess skips tests and docs. Vendored or minified files are skipped. A value that is itself a placeholder (contains example, changeme, your_, repeated characters) is ignored; the rest of the line does not matter.
- **Output:** kind and a redacted excerpt. The value is never printed.
- **Fix:** revoke and rotate first; then move to a secret manager or environment; purge history only after rotation.
- **Limits:** misses unusual formats; may flag test-like values outside test paths.

- **Confidence** drops to `low` when every hit is in a test, a document or a comment.

### AS-SEC-002 Private key material committed
- **Detects:** a `BEGIN ... PRIVATE KEY` header followed by base64 key material (next line, or on the same line). Regex literals and docs that merely mention the header do not trigger.
- **Fix:** treat as compromised; rotate; remove.

### AS-SEC-003 Environment file in tree
- **Detects:** `.env`, `.env.*` files not named `*.example`, `*.sample`, `*.template`. Contents are never read into the report.
- **Limits:** reads the working tree, not git tracking; a git-ignored local `.env` is still listed.

### AS-SEC-004 Dynamic code or shell execution
- **Detects:** `eval(` and `new Function(` (not when quoted in backticks), `child_process`-style `exec`/`execSync` with interpolated or concatenated strings (only in files that use `child_process`, `shelljs` or `execa`), `os.system(`, Python `subprocess` with `shell=True`.
- **Skips:** tests, docs, non-code files.
- **Fix:** argument arrays, parsers, allowlists.
- **Limits:** cannot prove tainted input.

### AS-SEC-005 SQL string building
- **Detects:** `query|execute|raw|prepare(` called with a template literal containing `${` or string concatenation and the line contains SQL words (select/insert/update/delete/create/drop/alter plus from/into/set/table/where/values); and uppercase SQL statements (`SELECT .. FROM`, `INSERT INTO`, `UPDATE .. SET`, `DELETE FROM`) combined with interpolation or concatenation on the same line.
- **Fix:** bind parameters.
- **Limits:** line-based; multi-line queries can be missed; interpolated identifiers that are already quoted or escaped are still reported (valid pattern, often not actionable).

### AS-SEC-007 Unsafe deserialization
- **Detects:** Python `pickle`, `marshal`, `dill` loads, `yaml.unsafe_load`, `yaml.full_load`, and `yaml.load` without a Safe loader. CWE-502.
- **False positives:** trusted local data.

### AS-SEC-008 Weak hash
- **Detects:** `hashlib.md5`/`sha1` (not when `usedforsecurity=False`) and Node `createHash('md5'|'sha1')`. CWE-327.
- **False positives:** checksums and cache keys.

### AS-SEC-009 Non-cryptographic randomness for a secret value
- **Detects:** `Math.random()` or Python `random` on a line naming a token, secret, password, OTP, nonce, session, API key or salt. CWE-338.
- **False positives:** a jitter value on such a line.

### AS-SEC-010 HTML built from a variable
- **Detects:** `innerHTML` / `outerHTML` assigned from a non-literal, `dangerouslySetInnerHTML`, `document.write` of a variable. Lines that mention sanitise or escape are skipped. CWE-79.
- **False positives:** content that is already safe.

### AS-SEC-011 Any origin allowed with credentials
- **Detects:** Wildcard or reflected CORS origin with credentials enabled within five lines. CWE-942.
- **False positives:** settings for two different routes that sit close together.

### AS-SEC-012 Token signature check disabled
- **Detects:** JWT algorithm `none`, or `jwt.decode` with verification off. CWE-347.
- **False positives:** text that only mentions the setting.

### AS-SEC-013 File path taken from the request
- **Detects:** A file read or send call whose argument uses request parameters, on one line. CWE-22.
- **False positives:** validated input.

### AS-SEC-014 Outbound URL taken from the request
- **Detects:** `fetch`, `axios`, `requests`, `urlopen` or `http.get` called with request parameters. CWE-918.
- **False positives:** allowlisted input.

### AS-SEC-015 XML external entities resolved
- **Detects:** Parser options that enable external entities. CWE-611.
- **False positives:** trusted documents.

### AS-SEC-016 OS command built from input
- **Detects:** PHP command functions with superglobals, Java `exec` with concatenation, Go shell `-c` with a variable, Ruby interpolated request values. CWE-78.
- **False positives:** validated input.

### AS-SEC-017 Weak cipher mode
- **Detects:** AES ECB, Java default `AES`, Node `createCipher`. CWE-327.
- **False positives:** single-block use.

### AS-SEC-006 TLS verification disabled
- **Detects:** `rejectUnauthorized: false`, `verify=False`, `InsecureSkipVerify: true`, `NODE_TLS_REJECT_UNAUTHORIZED=0` in code files (lines mentioning jwt, decode or signature are excluded: they disable signature checks, not TLS).
- **Limits:** may be a dev-only profile.

### AS-IAC-001 Over-permissive infrastructure
- **Detects:** Terraform `cidr_blocks = ["0.0.0.0/0"]`; Kubernetes `privileged: true`, `allowPrivilegeEscalation: true`, `hostNetwork: true`. Only `.tf`, `.hcl`, `.yaml`, `.yml` files; `0.0.0.0/0` is ignored when the surrounding ports are only 80/443.
- **Limits:** development containers that need privileged mode are still reported.

### AS-ARC-001 Circular dependency
- **Detects:** strongly connected components of size > 1 in the module graph. Test files, comment-only imports, imports of data files and the `(root)` pseudo-module are ignored.
- **Limits:** module = top-level directory heuristic; large frameworks can show wide cycles that are real but not actionable.

### AS-ARC-002 Layer inversion
- **Detects:** a file in a service/domain layer importing from presentation, or a data/persistence layer importing from service or presentation, using folder-name conventions (controllers/routes/handlers/api/views/pages/ui/web; services/usecases/application/domain; repositories/dao/db/database/models/persistence/infrastructure).
- **Limits:** relies on naming conventions.

### AS-ARC-003 Very large files
- **Detects:** non-test source files over 1000 lines, excluding vendored, minified, third-party-headed and literal-only data files.
- **Limits:** generated code that is not recognised.

### AS-OPS-001 No CI
- **Detects:** none of GitHub Actions, GitLab CI, Azure Pipelines, Jenkinsfile, CircleCI. Evidence kind is `unknown`.

### AS-OPS-002 No tests
- **Detects:** no `test/`, `tests/`, `__tests__`, `spec`, `e2e`, `*.test.*`, `*.spec.*`, `*_test.go|py`. Evidence kind is `unknown`.

### AS-OPS-003 Container runs as root
- **Detects:** a Dockerfile with no `USER`, or whose last `USER` is root/0. Test paths and developer-tooling folders (`.devcontainer`, `.github`, `.gitpod`) are skipped.

### AS-SUP-001 Missing lockfile
- **Detects:** `package.json` with dependencies and no `package-lock.json`, `pnpm-lock.yaml`, `yarn.lock`, `bun.lock(b)` beside it or at the root.

### AS-SUP-002 Unpinned ranges
- **Detects:** dependency version `latest` or `*` in `package.json`.

### AS-SUP-003 Unpinned base image
- **Detects:** `FROM image:latest` or `FROM image` without tag or digest.

### AS-AI-001 LLM plus execution sink
- **Detects:** a file that both calls an LLM API (OpenAI/Anthropic-style identifiers) and contains an AS-SEC-004 sink. Confidence is `low` because data flow is not proven.
- **Fix:** never execute model output; allowlisted tools with validated arguments, sandboxing, human approval.

### AS-DOC-001 / AS-DOC-002 Documentation gaps
- **Detects:** missing README; missing ADR directory in large codebases.

### AS-INT-001 / AS-INT-002 Known vulnerable or malicious dependency
- **Detects:** a lockfile package version inside an advisory range of the intel bundle you pass with `--intel`. Malicious-package advisories (OSV `MAL-`) are critical. KEV and EPSS raise the priority.
- **Fix:** upgrade to the fixed version named in the finding, or remove the package. Rotate secrets that were reachable by a malicious package.
- **Not detected:** anything absent from the bundle. No bundle means no finding and one `AS-INT-003` info note, never a clean bill.

### AS-INT-003 / AS-INT-004 Intel bundle state and coverage gaps
- **Detects:** a bundle that is unsigned, stale, expired, replayed or unreadable; lockfile entries that cannot be matched (git, path or unversioned sources).
- **Fix:** run `archsutra intel-sync`, sign the result, pass `--intel-key`.

### AS-SUP-004 / AS-SUP-005 / AS-SUP-006 Dependency hygiene
- **Detects:** lockfile entries fetched from a git or URL source or missing an integrity hash; packages with install scripts; names one edit from a popular package.
- **Fix:** use registry packages with integrity hashes, review install scripts, check the name against the one you meant.

### AS-EOL-001 End-of-life runtime, database or base image
- **Detects:** a pinned runtime, database, base image or framework version whose cycle is past end-of-life in the intel bundle.
- **Fix:** upgrade to a supported cycle named in the finding.

### AS-CI-001 pull_request_target workflow checks out the pull request head
- **Detects:** Code from an untrusted fork runs with a write token and repository secrets.
- **Fix:** Use `pull_request` for builds of fork code. If `pull_request_target` is needed, never check out or run the head; label-gate it and keep it read-only.

### AS-CI-002 Untrusted GitHub event text used inside a script
- **Detects:** A pull request title, branch name or comment can inject shell commands into the runner.
- **Fix:** Pass the value through an environment variable and quote it in the script.

### AS-CI-003 Workflow grants write-all token permissions
- **Detects:** Any compromised step can push code, edit releases and change settings.
- **Fix:** Start from `contents: read` and add only the scopes a job needs.

### AS-CI-004 Workflow does not set token permissions
- **Detects:** The token gets the repository default, which may be read-write.
- **Fix:** Add a top-level `permissions:` block with the least access.

### AS-CI-005 Action pinned to a branch
- **Detects:** The action author, or whoever takes over the repository, can change what runs in your pipeline at any time.
- **Fix:** Pin to a full commit SHA and let Dependabot update it.

### AS-CI-006 Action pinned to a tag, not a commit
- **Detects:** A moved or re-pointed tag changes what runs. This happened in real supply-chain attacks.
- **Fix:** Pin to a full commit SHA and keep the tag in a comment.

### AS-CI-007 Reusable workflow receives every secret
- **Detects:** The called workflow can read secrets it does not need.
- **Fix:** Pass only the named secrets the called workflow uses.

### AS-CI-008 Self-hosted runner on a pull request workflow
- **Detects:** On a public repository, a fork pull request can run code on your own machine and persist on it.
- **Fix:** Use GitHub-hosted runners for pull requests, or run self-hosted runners only for trusted branches and ephemeral jobs.

### AS-CI-009 Remote script piped into a shell
- **Detects:** Whatever the server returns at that moment runs with the build's privileges, with no hash check.
- **Fix:** Download to a file, verify a pinned checksum or signature, then run it. Prefer a package manager with a lockfile.

### AS-CI-010 workflow_run workflow uses artifacts or code from the triggering run
- **Detects:** A fork can influence the artifact or ref that a privileged follow-up workflow then trusts.
- **Fix:** Treat artifacts as untrusted input: validate them, never execute them, and do not check out `workflow_run.head_*` with write access.

### AS-CI-011 Dependency cache shared with an untrusted trigger
- **Detects:** A pull request can write a poisoned cache entry that a later trusted job restores.
- **Fix:** Do not use `actions/cache` in `pull_request_target` workflows, or use a cache key scoped to the pull request.

### AS-CI-012 Package publish without provenance
- **Detects:** Consumers cannot verify which workflow and commit produced the published package.
- **Fix:** Publish with `--provenance` from a workflow that has `id-token: write`.

### AS-CI-013 Long-lived registry token used to publish
- **Detects:** A stolen token publishes malicious versions until someone notices and revokes it.
- **Fix:** Use OIDC trusted publishing where the registry supports it, or a token scoped to one package with a short life.

### AS-CI-020 CI job image is not pinned
- **Detects:** The job image can change between runs and bring in a compromised or breaking layer.
- **Fix:** Pin the image to a version tag and, for release jobs, a digest.

### AS-CI-021 Secret set as a literal value in a CI file
- **Detects:** Everyone with read access to the repository can read the secret, and it stays in history.
- **Fix:** Store the value in the CI system's protected variables and reference it by name.

### AS-CI-022 Docker-in-Docker with a privileged or unencrypted daemon
- **Detects:** A job that controls the daemon controls the runner host.
- **Fix:** Use a rootless builder (Kaniko, BuildKit) or enable TLS and avoid `privileged: true` on shared runners.

### AS-DK-001 Dockerfile fetches a remote URL with ADD
- **Detects:** The file is not checked against a hash and can change under you.
- **Fix:** Use `curl` or `wget` in a RUN step with a pinned checksum, or COPY a vendored file.

### AS-DK-002 Secret baked into the image through ENV or ARG
- **Detects:** The value is stored in the image history and in every layer that follows.
- **Fix:** Use BuildKit secret mounts for build-time secrets and runtime environment variables for run-time ones.

### AS-DK-003 Dockerfile copies the whole build context without an ignore file
- **Detects:** `.env`, `.git` and local keys can end up inside the image.
- **Fix:** Add a `.dockerignore` that lists `.env*`, `.git` and local credentials, or copy named paths only.

### AS-DK-004 Dockerfile installs packages without pinned versions
- **Detects:** Rebuilds can pull different package versions.
- **Fix:** Pin versions you care about, or build from a pinned base image and rebuild on a schedule.

### AS-DK-005 Dockerfile has no HEALTHCHECK
- **Detects:** The orchestrator cannot tell a hung container from a healthy one.
- **Fix:** Add a HEALTHCHECK, or define a probe in the orchestrator.

### AS-DK-006 CMD or ENTRYPOINT uses shell form
- **Detects:** The process runs under `sh -c`, does not get signals, and stops slowly.
- **Fix:** Use the exec form: `CMD ["node", "server.js"]`.

### AS-DC-001 Compose service mounts the Docker socket
- **Detects:** The container can start any other container and take over the host.
- **Fix:** Remove the mount. If a tool needs the API, use a socket proxy with a narrow allowlist.

### AS-DC-002 Compose service shares the host network or process namespace
- **Detects:** The container can reach host-only services and sees host processes.
- **Fix:** Use a bridge network and publish only the ports you need.

### AS-DC-003 Database port published on every interface
- **Detects:** Anyone who can reach the host can try to connect to the database.
- **Fix:** Bind to loopback (`127.0.0.1:5432:5432`) or do not publish the port and use the compose network.

### AS-DC-004 Compose service uses a default or empty database password
- **Detects:** Well-known credentials let anyone on the network log in.
- **Fix:** Read the password from an environment file kept out of git or from Docker secrets.

## What the audit does not do

It does not execute code, query live systems, scan networks, inspect cloud accounts, read git history, or assess runtime behavior. Use the skills and your own judgment to cover those areas.
