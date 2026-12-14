// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah

export interface LspMessage {
  jsonrpc?: string;
  id?: number | null;
  method?: string;
  params?: { textDocument?: { text?: string; uri?: string } };
}

/** One document, one pattern. Not a full audit and not a JetBrains plugin. */
export function lspResponse(msg: LspMessage): Record<string, unknown> | undefined {
  if (msg.method === 'initialize') {
    return { jsonrpc: '2.0', id: msg.id ?? null, result: { capabilities: { textDocumentSync: 1 } } };
  }
  if (msg.method === 'shutdown') return { jsonrpc: '2.0', id: msg.id ?? null, result: null };
  if (msg.method === 'textDocument/didOpen' || msg.method === 'textDocument/didChange') {
    const text = msg.params?.textDocument?.text ?? '';
    const diagnostics = /\beval\s*\(/.test(text)
      ? [{ range: { start: { line: 0, character: 0 }, end: { line: 0, character: 4 } }, severity: 1, source: 'archsutra', message: 'AS-SEC-004 pattern in this document. The LSP checks the open file only.' }]
      : [];
    return {
      jsonrpc: '2.0',
      method: 'textDocument/publishDiagnostics',
      params: { uri: msg.params?.textDocument?.uri ?? '', diagnostics },
    };
  }
  return undefined;
}

export function lspFrame(raw: string): string {
  const marked = /Content-Length:\s*(\d+)\s*\r?\n\r?\n([\s\S]*)$/i.exec(raw);
  const body = marked ? marked[2].slice(0, Number(marked[1])) : raw.trim();
  if (!body) return '';
  const msg = JSON.parse(body) as LspMessage;
  const response = lspResponse(msg);
  if (!response) return '';
  const payload = JSON.stringify(response);
  return `Content-Length: ${Buffer.byteLength(payload)}\r\n\r\n${payload}`;
}
