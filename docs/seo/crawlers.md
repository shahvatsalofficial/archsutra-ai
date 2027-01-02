# AI crawler choice

**Choice:** allow all crawlers, including AI crawlers, on the public documentation. The pages are public, Apache-2.0 project documentation, and nothing on them is private.

## What can and cannot enforce it

- This site is a GitHub Pages project site under `shahvatsalofficial.github.io/archsutra-ai/`. Crawlers read `robots.txt` only from the host root, `https://shahvatsalofficial.github.io/robots.txt`, so the file in this repository is not read by them.
- With no file at the host root, crawling is allowed. That matches the choice above, so nothing has to be enforced today.
- To restrict a crawler later, add the rule to a `robots.txt` in a `shahvatsalofficial.github.io` repository, or serve the site from a custom domain.

## What this does not promise

`llms.txt`, `llms-full.txt` and the Markdown page copies help tools that choose to read them. Google states that it does not use `llms.txt` or Markdown copies for Search or AI Overviews. Nothing here promises a ranking or a citation.
