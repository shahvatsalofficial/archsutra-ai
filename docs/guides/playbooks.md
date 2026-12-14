# Playbooks

<!-- summary: Six situations, each with a command, a limit, and a 30-day next step. -->

These use this repository's fixtures and the published CLI. They are not separate product repos.

| Situation | Start | Does not cover |
|---|---|---|
| Fintech | `npx --yes archsutra-ai@0.7.0 audit fixtures/brownfield-monolith --fail-on high` | Payment-network certification |
| Healthcare | `npx --yes archsutra-ai@0.7.0 audit . --output arch-report` then read secrets findings | HIPAA attestation |
| Startup MVP | `npx --yes archsutra-ai@0.7.0 map . --output arch-map` | Product-market claims |
| AI-agent product | `npx --yes archsutra-ai@0.7.0 install --host claude --target . --dry-run` | Model quality |
| Legacy monolith | `npx --yes archsutra-ai@0.7.0 audit fixtures/brownfield-monolith --output arch-report` | A full rewrite plan |
| Air-gapped | `npx --yes archsutra-ai@0.7.0 audit . --offline --output arch-report` | `intel-sync` (needs network) |

30-day next step for each: keep a baseline (`archsutra baseline create`) and fail CI only on new highs (`audit --fail-on-new --fail-on high`).
