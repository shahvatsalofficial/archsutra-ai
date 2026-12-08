// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah

import { createHash, createPrivateKey, createPublicKey, sign, verify, type KeyObject } from 'node:crypto';
import { UsageError } from './write.js';

/** DSSE payload type for a local ArchSutra report signature. Not a Sigstore or in-toto release attestation. */
export const PAYLOAD_TYPE = 'application/vnd.archsutra.report+json';

/** There is no intel bundle in this package. The attestation records that fact and its hash. */
export const INTEL_BUNDLE = 'not-shipped';

export interface ReportStatement {
  tool: 'archsutra-ai';
  toolVersion: string;
  ruleSetSha256: string;
  intelBundle: typeof INTEL_BUNDLE;
  intelBundleSha256: string;
  repoCommit: string | null;
  generatedAt: string;
  artifacts: { path: string; sha256: string }[];
}

export interface ReportSignature {
  keyid: string;
  sig: string;
}

export interface ReportEnvelope {
  payloadType: string;
  payload: string;
  signatures: ReportSignature[];
}

/** DSSE Pre-Authentication Encoding: ASCII lengths, then the raw bytes. */
export function pae(payloadType: string, payload: Buffer): Buffer {
  const kind = Buffer.from(payloadType, 'utf8');
  return Buffer.concat([
    Buffer.from('DSSEv1 ', 'utf8'),
    Buffer.from(String(kind.length), 'utf8'),
    Buffer.from(' ', 'utf8'),
    kind,
    Buffer.from(' ', 'utf8'),
    Buffer.from(String(payload.length), 'utf8'),
    Buffer.from(' ', 'utf8'),
    payload,
  ]);
}

function ed25519(pem: string, which: 'private' | 'public'): KeyObject {
  let key: KeyObject;
  try {
    key = which === 'private' ? createPrivateKey(pem) : createPublicKey(pem);
  } catch {
    throw new UsageError(`${which === 'private' ? 'Signing' : 'Verify'} key is not a PEM ${which} key.`);
  }
  if (key.asymmetricKeyType !== 'ed25519') throw new UsageError(`${which === 'private' ? 'Signing' : 'Verify'} key must be Ed25519.`);
  return key;
}

export function assertEd25519Private(pem: string): void {
  ed25519(pem, 'private');
}

function keyId(publicKey: KeyObject): string {
  const der = publicKey.export({ type: 'spki', format: 'der' });
  return createHash('sha256').update(der).digest('hex');
}

export function sha256(bytes: string | Buffer): string {
  return createHash('sha256').update(bytes).digest('hex');
}

export function ruleSetSha256(rows: readonly { id: string; title: string }[]): string {
  return sha256(rows.map((row) => `${row.id} ${row.title}`).join('\n'));
}

export function intelBundleSha256(): string {
  return sha256(INTEL_BUNDLE);
}

export function buildStatement(input: {
  toolVersion: string;
  rules: readonly { id: string; title: string }[];
  repoCommit: string | null;
  generatedAt: string;
  artifacts: { path: string; sha256: string }[];
}): ReportStatement {
  return {
    tool: 'archsutra-ai',
    toolVersion: input.toolVersion,
    ruleSetSha256: ruleSetSha256(input.rules),
    intelBundle: INTEL_BUNDLE,
    intelBundleSha256: intelBundleSha256(),
    repoCommit: input.repoCommit,
    generatedAt: input.generatedAt,
    artifacts: input.artifacts,
  };
}

export function statementBytes(statement: ReportStatement): Buffer {
  return Buffer.from(`${JSON.stringify(statement)}\n`, 'utf8');
}

/** Sign raw file bytes. The caller chooses the output path and does not store the private key. */
export function signBytes(payload: Buffer, privatePem: string, payloadType = PAYLOAD_TYPE): ReportEnvelope {
  const privateKey = ed25519(privatePem, 'private');
  const publicKey = createPublicKey(privateKey);
  const sig = sign(null, pae(payloadType, payload), privateKey);
  return {
    payloadType,
    payload: payload.toString('base64'),
    signatures: [{ keyid: keyId(publicKey), sig: sig.toString('base64') }],
  };
}

export function verifyEnvelope(envelope: ReportEnvelope, publicPem: string): { ok: boolean; payload: Buffer } {
  const publicKey = ed25519(publicPem, 'public');
  const payload = Buffer.from(String(envelope.payload ?? ''), 'base64');
  const first = envelope.signatures?.[0];
  if (!envelope.payloadType || !first?.sig || first.keyid !== keyId(publicKey)) return { ok: false, payload };
  const ok = verify(null, pae(envelope.payloadType, payload), publicKey, Buffer.from(first.sig, 'base64'));
  return { ok, payload };
}
