import { readFileSync, realpathSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { runAudit } from './audit.js';
import { diffFindings } from './drift.js';
import { safeJoin } from './fsutil.js';
import { buildMap } from './map.js';
import { findingsJson } from './report.js';

interface Rpc {
  jsonrpc?: string;
  id?: number | string | null;
  method?: string;
  params?: { name?: string; arguments?: Record<string, unknown>; protocolVersion?: string };
}

const PROTOCOLS = ['2025-06-18', '2025-03-26', '2024-11-05'];
const MAX_TEXT = 200_000;
const str = { type: 'string' };
const annotations = { readOnlyHint: true, openWorldHint: false };

const TOOLS = [
  { name: 'archsutra_audit', description: 'Offline architecture audit of a directory inside the server root. Returns findings JSON. Read-only. No network.', inputSchema: { type: 'object', properties: { path: str }, required: ['path'] }, annotations },
  { name: 'archsutra_map', description: 'Offline module map: ecosystems, edges, cycles, blind spots. Directory must be inside the server root. Read-only.', inputSchema: { type: 'object', properties: { path: str }, required: ['path'] }, annotations },
  { name: 'archsutra_drift', description: 'Diff two findings.json files inside the server root.', inputSchema: { type: 'object', properties: { before: str, after: str }, required: ['before', 'after'] }, annotations },
];

/** Resolve a tool argument inside the root, following symlinks, so an injected prompt cannot read elsewhere. */
function within(root: string, p: unknown): string {
  const real = realpathSync(safeJoin(root, String(p ?? '.')));
  return safeJoin(root, real);
}

async function callTool(root: string, name: string, args: Record<string, unknown>): Promise<object> {
  if (name === 'archsutra_audit') return findingsJson(await runAudit(within(root, args.path)));
  if (name === 'archsutra_map') return buildMap(within(root, args.path));
  if (name === 'archsutra_drift') {
    const load = async (p: unknown) => {
      const raw = JSON.parse(await readFile(within(root, p), 'utf8'));
      const list = Array.isArray(raw) ? raw : raw.findings;
      if (!Array.isArray(list)) throw new Error('File has no findings array.');
      return list;
    };
    return diffFindings(await load(args.before), await load(args.after));
  }
  throw new Error(`Unknown tool ${name}`);
}

/** MCP stdio transport: one JSON-RPC message per line, answered as it arrives, until stdin closes. */
export async function serveMcp(rootDir: string): Promise<void> {
  const root = realpathSync(path.resolve(rootDir));
  const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string };
  const send = (body: object) => process.stdout.write(`${JSON.stringify({ jsonrpc: '2.0', ...body })}\n`);
  const fail = (id: Rpc['id'], code: number, message: string) => send({ id, error: { code, message } });

  for await (const line of createInterface({ input: process.stdin, crlfDelay: Infinity })) {
    if (!line.trim()) continue;
    let msg: Rpc;
    try {
      msg = JSON.parse(line) as Rpc;
    } catch {
      fail(null, -32700, 'Parse error');
      continue;
    }
    if (msg?.id === undefined || msg.id === null) continue; // notification
    const { id, method, params } = msg;
    if (method === 'initialize') {
      const asked = String(params?.protocolVersion ?? '');
      send({ id, result: { protocolVersion: PROTOCOLS.includes(asked) ? asked : PROTOCOLS[0], capabilities: { tools: {} }, serverInfo: { name: 'archsutra', version } } });
    } else if (method === 'ping') send({ id, result: {} });
    else if (method === 'tools/list') send({ id, result: { tools: TOOLS } });
    else if (method === 'resources/list') send({ id, result: { resources: [] } });
    else if (method === 'prompts/list') send({ id, result: { prompts: [] } });
    else if (method === 'tools/call') {
      const name = String(params?.name);
      if (!TOOLS.some((t) => t.name === name)) {
        fail(id, -32602, `Unknown tool ${name}`);
        continue;
      }
      try {
        const data = await callTool(root, name, params?.arguments ?? {});
        const full = JSON.stringify(data);
        send({
          id,
          result: full.length <= MAX_TEXT
            ? { content: [{ type: 'text', text: full }], structuredContent: data }
            : { content: [{ type: 'text', text: `${full.slice(0, MAX_TEXT)}\n[TRUNCATED: ${full.length} characters. Audit a sub-directory for the full result.]` }] },
        });
      } catch (e) {
        send({ id, result: { content: [{ type: 'text', text: e instanceof Error ? e.message : String(e) }], isError: true } });
      }
    } else fail(id, -32601, `Method not found: ${method}`);
  }
}
