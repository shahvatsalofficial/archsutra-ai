# First 15 minutes

<!-- summary: Role paths that end with one concrete artefact. -->

Pick one role. Each path uses the offline CLI and ends with a file you can open.

| Role | Command | Artefact |
|---|---|---|
| Developer | `npx --yes archsutra-ai@0.8.1 audit . --output arch-report` | `arch-report/audit-report.html` |
| Tech lead | `npx --yes archsutra-ai@0.8.1 map . --output arch-map` | `arch-map/current-state.html` |
| Security | `npx --yes archsutra-ai@0.8.1 audit . --fail-on high` | exit code 0 or 1 in CI |
| CTO | open the trust centre | [Trust centre](../handbook/17-trust-centre.md) |
| Platform / SRE | `npx --yes archsutra-ai@0.8.1 inventory .` | stdout inventory |
| AI IDE | `npx --yes archsutra-ai@0.8.1 install --host cursor --target . --dry-run` | install plan, nothing written |

Diagrams in HTML are inline SVG. No CDN. `--plain` keeps CLI text linear. `--lang hi` prints a short banner (`en`, `hi`, `gu`, `es`, `de`, `ja`).
