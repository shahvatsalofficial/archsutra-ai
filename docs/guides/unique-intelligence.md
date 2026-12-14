# Unique intelligence

One release, `0.6.0`, adds the commands below. They are static and offline unless a flag says otherwise. None of them is a certification.

```bash
npx --yes archsutra-ai@0.8.1 config .
npx --yes archsutra-ai@0.8.1 paths .
npx --yes archsutra-ai@0.8.1 readiness .
npx --yes archsutra-ai@0.8.1 comment .
npx --yes archsutra-ai@0.8.1 living . --output arch-living
npx --yes archsutra-ai@0.8.1 compliance .
npx --yes archsutra-ai@0.8.1 fix .
npx --yes archsutra-ai@0.8.1 hotspots .
npx --yes archsutra-ai@0.8.1 portfolio .
npx --yes archsutra-ai@0.8.1 arch-diff . --baseline map.json
npx --yes archsutra-ai@0.8.1 trackers . --output arch-issues
npx --yes archsutra-ai@0.8.1 explain .
npx --yes archsutra-ai@0.8.1 demo
npx --yes archsutra-ai@0.8.1 skills-eval
npx --yes archsutra-ai@0.8.1 study .
npx --yes archsutra-ai@0.8.1 audit . --changed-since HEAD --cache
```

`.archsutra/config.json` holds a preset, module depth, boundaries, a cycle budget, path aliases, and literal custom rules. Custom rules are substrings, not regular expressions.

`paths` walks module edges toward names that look like data stores. The path is inferred.

`readiness` rates reliability from CI and tests. Performance, scalability, data integrity, and cost stay `not assessed` unless a file or a datastore name is actually there. A rating is not a load test or a bill.

`fix` prints a diff that changes `USER root` to `USER app`. `--apply` writes that diff. Other fixes stay in the handoff text.

`plugin add` copies a pack only after an Ed25519 signature matches. The public key sits beside the pack. There is no network registry.

`serve` reads files from one directory on `127.0.0.1`. `--port` chooses the port. Nothing is sent out.

`explain --ollama` accepts `http://127.0.0.1` and `/api/generate` only. `--offline` refuses it. The finding text is wrapped so a model is told to ignore instructions inside it.

`skills-eval` checks that skill files have a heading. It does not launch Claude Code, Cursor, Codex, Copilot, or Gemini CLI.

Import graphs now include PHP `require`, Ruby `require_relative`, Swift `import`, and Dart `import`, plus TypeScript aliases from the config file.

The compliance table includes a column for controls a static scan cannot show. That table is not SOC 2, ISO 27001, PCI DSS, CRA, NIS2, or DORA evidence.
