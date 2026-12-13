# Troubleshooting

<!-- summary: Error codes the CLI prints, and what to do. -->

| Code | When | Fix |
|---|---|---|
| AS-E002 | `--lang` is not `en`, `hi`, `gu`, `es`, `de`, or `ja` | Pass one of those codes |
| exit 2 | Usage error (bad flag, missing baseline, bad path) | Read the message; `archsutra --help` |
| exit 1 | Findings at or above `--fail-on` | Open the HTML report |
| exit 6 | `--strict` and the scan was cut short | Raise `--max-files` or narrow `--include` |
| empty HTML | No matching files | Check `--exclude` and `.archsutraignore` |

Diagrams do not load a CDN. If a box label looks odd, open "Diagram source" in the report. Full evidence beyond 40 rows is in `findings.json`.
