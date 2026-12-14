<!--meta nav="Agent repair tasks" group="Start here" desc="Copy one agent_tasks block into Claude Code, Cursor, or GitHub Copilot after an audit."-->
# Agent repair tasks

When a rule fails, `findings.json` and `audit-report.md` include an `agent_tasks` block. Each task has a goal, constraints, files, and a validation command. The CLI stays offline. Nothing is uploaded.

## One copy-paste

```bash
npx --yes archsutra-ai@0.8.1 audit . --json > findings.json
```

Open `findings.json`, find `agent_tasks`, and paste one object into your AI IDE:

- **Claude Code:** paste the task and ask it to edit only the listed files, then run the validation command.
- **Cursor:** paste into chat or an agent prompt. Keep the file list as the edit boundary.
- **GitHub Copilot:** paste into Copilot Chat in the repo. Ask it to stop when the validation command exits 0.

Validation is always:

```bash
archsutra audit . --fail-on high
```

## What each field means

| Field | Meaning |
|---|---|
| `goal` | The fix text from the finding |
| `constraints` | Acceptance text, caveats, severity, confidence, and the human verify note |
| `files` | Evidence paths. Prefer editing only these |
| `validation` | Offline re-audit command |

## Limits

- Heuristics. A green re-audit is not a certification.
- The marketing page on shahvatsal.com is not updated by this release.
- Example workflow: `examples/agent-tasks.yml`.
