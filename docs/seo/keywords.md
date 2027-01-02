# Search phrases

Phrases the project wants to be found by, what a searcher wants, and where each phrase is answered. A phrase is listed only where the product really does that thing. No hidden text, no keyword stuffing and no promise of a ranking.

| Phrase | What the searcher wants | Answered on |
|---|---|---|
| software architecture audit | A tool that reviews a repository's architecture with evidence | `index.md`, `guides/getting-started.md` |
| architecture rules as code | Checks for layering and forbidden imports that run in CI | `guides/import-foreign-rules.md`, `handbook/12-rule-catalog.md` |
| architecture intelligence | Maps of modules and imports, and what changed between two runs | `handbook/04-architecture.md`, `guides/how-it-works.md` |
| attack paths | How a weakness can be reached. `archsutra paths` lists inferred module paths from entry points to data stores; they are not proven attacks | `guides/real-world-scenarios.md` |

## Rival names

Used only on the comparison page, with a source and a date: dependency-cruiser, import-linter, ArchUnit, Semgrep, CodeQL.

## Submitting the site

`robots.txt` in a project Pages site is not read by crawlers (see [crawler choice](crawlers.md)), so submit `sitemap.xml` in Google Search Console and Bing Webmaster Tools. Those are owner steps and are `NOT_RUN` until done.
