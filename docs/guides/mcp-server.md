# Use ArchSutra as an MCP server

<!-- summary: Connect ArchSutra to Claude Code, Cursor, VS Code, Codex or Gemini CLI over MCP, keep it inside one folder, and fix common problems. -->

Your AI assistant can run ArchSutra itself: ask for an audit and it receives findings with `file:line` evidence.

> **Release status.** These steps need the release after `0.1.5`, or a build from `main`. The `mcp` command in `0.1.5` does not answer standard MCP clients.

> **Tested how far.** An automated test drives the server like a client does (initialize, ping, list, call, keep stdin open). The configurations below follow each tool's documented format but have **not** been run inside those tools or MCP Inspector.

## How it fits

```mermaid
sequenceDiagram
  participant A as AI assistant
  participant S as archsutra mcp
  participant F as Files inside --root
  A->>S: initialize
  S-->>A: protocol version and tool list
  A->>S: tools/call archsutra_audit (path)
  S->>F: read only
  S-->>A: findings with file and line
  A->>S: tools/call with a path outside --root
  S-->>A: error, nothing read
```

## Tools

| Tool | Arguments | Returns |
|---|---|---|
| `archsutra_audit` | `path` | Findings JSON |
| `archsutra_map` | `path` | Modules, dependencies, cycles, blind spots |
| `archsutra_drift` | `before`, `after` (two `findings.json` files) | Added, removed and changed locations |

All three are read-only. Paths are relative to `--root`.

## Configure your assistant

From a build of `main`, replace `npx --yes archsutra-ai@latest` with `node /path/to/archsutra-ai/dist/cli.js`.

**Claude Code** (`.mcp.json` in the project) and **Cursor** (`.cursor/mcp.json`):

```json
{ "mcpServers": { "archsutra": { "command": "npx", "args": ["--yes", "archsutra-ai@latest", "mcp", "--root", "."] } } }
```

**VS Code with GitHub Copilot** (`.vscode/mcp.json`):

```json
{ "servers": { "archsutra": { "type": "stdio", "command": "npx", "args": ["--yes", "archsutra-ai@latest", "mcp", "--root", "${workspaceFolder}"] } } }
```

**OpenAI Codex** (`~/.codex/config.toml`):

```toml
[mcp_servers.archsutra]
command = "npx"
args = ["--yes", "archsutra-ai@latest", "mcp", "--root", "/path/to/project"]
```

**Gemini CLI** (`.gemini/settings.json`):

```json
{ "mcpServers": { "archsutra": { "command": "npx", "args": ["--yes", "archsutra-ai@latest", "mcp", "--root", "."] } } }
```

## Security

- `--root` is the boundary. The server resolves each path, follows symlinks, and refuses anything outside. Use the narrowest folder you need.
- An assistant can be steered by text it has read. Treat tool arguments as untrusted; that is why the boundary is enforced by the server.
- Results contain file paths and redacted excerpts. Your assistant sends them to its model provider.

## Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| No tools appear, or the client times out | Version `0.1.5` or older | Use a build of `main` or the next release |
| `Path escapes root` | The assistant asked outside `--root` | Pass a path inside the project, or widen `--root` deliberately |
| `Path not found` at start | `--root` is not a folder | Use an absolute path |
| Result says `TRUNCATED` | The project is large | Ask it to audit a sub-folder |
| Windows: `npx` not found by the client | The client does not use your shell | Set `"command": "cmd"` and put `"/c", "npx"` first in `args` |
