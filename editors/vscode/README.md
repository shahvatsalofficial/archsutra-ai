# ArchSutra for VS Code

This folder is the extension source. It is not published to the Marketplace in this release.

The extension starts a terminal running `npx --yes archsutra-ai audit . --output arch-report`.

Inline diagnostics for one open file: run `archsutra lsp` and point a client at that stdio server. The server checks the open document for an `eval(` pattern. It does not audit the whole workspace on each keystroke.

JetBrains and other editors can import `findings.sarif` from `archsutra audit . --output arch-report`.
