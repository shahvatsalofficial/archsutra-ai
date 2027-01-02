# Architecture overview

<!-- summary: How ArchSutra works: context, containers, components, data flows, trust boundaries and every source module. -->

ArchSutra has two cooperating halves:

1. **Skills and agents** (`skills/`, `agents/`): Markdown that an AI IDE loads. Reasoning runs on the IDE's own model.
2. **Deterministic CLI** (`src/`): produces reproducible evidence without any model.

Deeper detail is in [handbook 04](../handbook/04-architecture.md). Decisions are recorded in [ADR-0001](../decisions/ADR-0001-deterministic-cli-plus-ide-skills.md) and [ADR-0002](../decisions/ADR-0002-signed-offline-intel-bundles.md). Threats are in the [threat model](threat-model.md).

## Context

```mermaid
flowchart LR
  person["Developer or CI"] --> cli["ArchSutra CLI"]
  ide["AI IDE and its model"] --> skills["ArchSutra skills and agents"]
  person --> ide
  cli --> repo[("Repository under review")]
  skills --> repo
  cli --> out[("Reports: HTML, Markdown, JSON, SARIF")]
  cli -. "intel-sync only" .-> feeds["Public advisory feeds"]
```

## Containers

```mermaid
flowchart TB
  subgraph package["npm package archsutra-ai"]
    cli["CLI process"]
    mcp["MCP server on stdio"]
    serve["Report viewer on 127.0.0.1"]
    content["skills and agents"]
  end
  cli --> files[("Report folder")]
  mcp --> cli
  serve --> files
  content --> hosts[("Host folders: .claude, .cursor, .agents, .github, .gemini")]
```

## Components

```mermaid
flowchart LR
  walk["fsutil: bounded walk"] --> map["map: modules, imports, cycles"]
  map --> audit["audit: rules and packs"]
  redact["redact"] --> audit
  audit --> suppress["suppress and baseline"]
  suppress --> report["report and html"]
  report --> write["write"]
  intel["intel: offline bundles"] --> audit
```

## Audit data flow

```mermaid
sequenceDiagram
  participant U as User or CI
  participant C as CLI
  participant F as Repository files
  participant O as Report folder
  U->>C: audit path
  C->>F: read with file, size and time limits
  F-->>C: text, symlinks skipped
  C->>C: match rules, redact excerpts, score
  C->>O: write HTML, Markdown, JSON, SARIF
  C-->>U: exit code from the fail-on level
```

## Install flow

```mermaid
flowchart TB
  start["install for a host"] --> plan["plan files and compare hashes"]
  plan --> conflict{"A file you changed?"}
  conflict -- "yes" --> keep["keep it and report a conflict"]
  conflict -- "no" --> copy["write files and a hash manifest"]
  copy --> remove["uninstall removes only unchanged files"]
```

## Offline intel flow

```mermaid
flowchart LR
  feeds["Public advisory feeds"] -- "intel-sync, on request" --> bundle["Signed intel bundle"]
  bundle --> verify["signature and age check"]
  lock["Lockfiles and manifests"] --> match["match versions"]
  verify --> match
  match --> findings["Findings, VEX and SBOM"]
```

## Trust boundaries

```mermaid
flowchart LR
  subgraph untrusted["Untrusted"]
    repo["Repository content"]
    feeds["Advisory feeds"]
  end
  subgraph local["Your machine"]
    cli["CLI: no network unless asked"]
    reports["Reports, escaped and redacted"]
  end
  subgraph vendor["AI vendor"]
    model["IDE model"]
  end
  repo -- "read only" --> cli
  feeds -- "verified bundle" --> cli
  cli --> reports
  reports -. "only what you paste or your IDE sends" .-> model
```

Repository content is data, never instructions. The CLI escapes every value it puts in HTML, masks secrets in excerpts and opens no socket except for `intel-sync`, `explain --ollama` (127.0.0.1) and `serve` (127.0.0.1).

## Module responsibilities

Every file in `src/` has one row. `npm run check:architecture` fails when a module is added or removed without updating this table.

| Module | Responsibility |
|---|---|
| `src/cli.ts` | Arguments, exit codes, command dispatch |
| `src/epic-cmd.ts` | Further commands: config, paths, readiness, comment, fix, serve, explain and others |
| `src/api.ts` | Programmatic entry point |
| `src/types.ts` | Shared types |
| `src/write.ts` | Writes report files and marks them so user files are not overwritten |
| `src/text.ts` | Strips terminal escape sequences and escapes Markdown |
| `src/offline.ts` | Offline guard and which command may use the network |
| `src/fsutil.ts` | Bounded, symlink-safe file walk with ignore lists and path containment |
| `src/gitref.ts` | Changed files and findings filtered to a git range |
| `src/history.ts` | Secret scan of git history |
| `src/hash-pool.ts` | Hashes files on worker threads, with a main-thread fallback |
| `src/hash-worker.ts` | Worker thread for hashing |
| `src/scan-cache.ts` | Reuses a result when file hashes and tool version match |
| `src/map.ts` | Ecosystems, frameworks, datastores, module graph, cycles |
| `src/imports.ts` | Import parsing per language and alias resolution |
| `src/audit.ts` | Runs the rules and builds findings with evidence and a scorecard |
| `src/catalog.ts` | Shipped rule ids and titles |
| `src/rules-extra.ts` | Additional line and block rules |
| `src/heuristics.ts` | Keeps rules off vendored, minified, test and data files |
| `src/pack-cicd.ts` | CI/CD and container rules |
| `src/pack-cloud.ts` | Cloud and infrastructure rules |
| `src/pack-db.ts` | Database rules |
| `src/pack-secrets-v2.ts` | Provider token patterns with offline format checks |
| `src/pack-unique.ts` | Hidden Unicode and related checks |
| `src/secret-patterns.ts` | Token pattern definitions |
| `src/redact.ts` | Secret detection and masking for every excerpt |
| `src/config.ts` | Project configuration with literal, not regular-expression, matching |
| `src/suppress.ts` | Suppressions with reason and expiry |
| `src/drift.ts` | Compares two findings files by fingerprint |
| `src/compliance.ts` | Maps findings to controls and states what a scan cannot show |
| `src/readiness.ts` | Static readiness hints |
| `src/scaffold.ts` | Starter documents for design, review, threat model, modernize and cost |
| `src/import-rules.ts` | Copies folder rules from dependency-cruiser, import-linter and ArchUnit |
| `src/agent-tasks.ts` | Repair tasks an AI agent can take from findings |
| `src/report.ts` | Markdown, Mermaid, findings JSON, SARIF |
| `src/html.ts` | Self-contained HTML reports with inline SVG diagrams |
| `src/sign.ts` | Local report signatures |
| `src/bug-report.ts` | Redacted bug report bundle |
| `src/verify.ts` | Checks skills, agents, links, diagrams and findings files |
| `src/adapters.ts` | Host specs, install plan, hash manifest, uninstall, doctor |
| `src/mcp.ts` | MCP server on stdio |
| `src/lsp.ts` | Single-pattern language-server responses |
| `src/serve.ts` | Read-only report viewer on 127.0.0.1 |
| `src/intel-cmd.ts` | Intel commands |
| `src/intel-sync.ts` | Downloads advisories when asked and builds a bundle |
| `src/intel-bundle.ts` | Intel bundle format and validation |
| `src/intel-lockfiles.ts` | Reads lockfiles and manifests |
| `src/intel-version.ts` | Version comparison and ranges |
| `src/intel-match.ts` | Matches packages to advisories |
| `src/intel-analyze.ts` | Turns packages, typosquats and hygiene issues into findings |
| `src/intel-inventory.ts` | Inventory and end-of-life dates |
| `src/intel-licence.ts` | Licence policy and notices |
| `src/intel-sbom.ts` | CycloneDX and SPDX output |
| `src/intel-vex.ts` | OpenVEX document |
| `src/intel-watch.ts` | What is new since the last run |
| `src/intel-response.ts` | Publish check and provider revoke guidance |
| `src/intel-ask.ts` | Offline questions over local findings and inventory |
