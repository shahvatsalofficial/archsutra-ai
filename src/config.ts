// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 Vatsal Shah

import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { Severity } from './types.js';

export interface LayerDef {
  name: string;
  pattern: string;
}

export interface Boundary {
  from: string;
  to: string;
  allow: boolean;
}

export interface Fitness {
  id: string;
  maxCycles?: number;
}

/** Literal substring. Not a regular expression, so a pack cannot ship a ReDoS pattern. */
export interface CustomRule {
  id: string;
  pattern: string;
  severity: Severity;
}

export interface ArchConfig {
  preset: 'layered' | 'none';
  moduleDepth: number;
  layers: LayerDef[];
  boundaries: Boundary[];
  fitness: Fitness[];
  customRules: CustomRule[];
  aliases: Record<string, string>;
}

export const DEFAULT_CONFIG: ArchConfig = {
  preset: 'layered',
  moduleDepth: 1,
  layers: [],
  boundaries: [],
  fitness: [],
  customRules: [],
  aliases: {},
};

const SEV = new Set<Severity>(['critical', 'high', 'medium', 'low', 'info']);
const ID = /^[A-Za-z][A-Za-z0-9-]{2,40}$/;

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigError';
  }
}

function isObj(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function boundArray(v: unknown, label: string, max: number): unknown[] {
  if (v === undefined) return [];
  if (!Array.isArray(v) || v.length > max) throw new ConfigError(`AS-E003: ${label} must be an array of at most ${max}.`);
  return v;
}

export function parseConfig(raw: unknown): ArchConfig {
  if (!isObj(raw)) throw new ConfigError('AS-E003: config must be a JSON object.');
  const preset = raw.preset ?? 'layered';
  if (preset !== 'layered' && preset !== 'none') throw new ConfigError('AS-E003: preset must be layered or none.');
  const moduleDepth = raw.moduleDepth ?? 1;
  if (typeof moduleDepth !== 'number' || !Number.isInteger(moduleDepth) || moduleDepth < 1 || moduleDepth > 4) {
    throw new ConfigError('AS-E003: moduleDepth must be an integer from 1 to 4.');
  }
  const layers = boundArray(raw.layers, 'layers', 20).map((row) => {
    if (!isObj(row) || typeof row.name !== 'string' || typeof row.pattern !== 'string') throw new ConfigError('AS-E003: each layer needs name and pattern.');
    if (row.name.length > 40 || row.pattern.length > 80) throw new ConfigError('AS-E003: layer name or pattern is too long.');
    return { name: row.name, pattern: row.pattern };
  });
  const boundaries = boundArray(raw.boundaries, 'boundaries', 40).map((row) => {
    if (!isObj(row) || typeof row.from !== 'string' || typeof row.to !== 'string' || typeof row.allow !== 'boolean') {
      throw new ConfigError('AS-E003: each boundary needs from, to, and allow.');
    }
    if (row.from.length > 80 || row.to.length > 80 || row.from.includes('..') || row.to.includes('..')) throw new ConfigError('AS-E003: boundary path is invalid.');
    return { from: row.from, to: row.to, allow: row.allow };
  });
  const fitness = boundArray(raw.fitness, 'fitness', 20).map((row) => {
    if (!isObj(row) || typeof row.id !== 'string' || !ID.test(row.id)) throw new ConfigError('AS-E003: fitness id is invalid.');
    if (row.maxCycles !== undefined && (typeof row.maxCycles !== 'number' || !Number.isInteger(row.maxCycles) || row.maxCycles < 0 || row.maxCycles > 20)) {
      throw new ConfigError('AS-E003: maxCycles must be an integer from 0 to 20.');
    }
    return { id: row.id, ...(row.maxCycles === undefined ? {} : { maxCycles: row.maxCycles }) };
  });
  const customRules = boundArray(raw.customRules, 'customRules', 40).map((row) => {
    if (!isObj(row) || typeof row.id !== 'string' || typeof row.pattern !== 'string' || typeof row.severity !== 'string') {
      throw new ConfigError('AS-E003: each custom rule needs id, pattern, and severity.');
    }
    if (!ID.test(row.id) || row.id.startsWith('AS-')) throw new ConfigError('AS-E003: custom rule id must not use the AS- prefix.');
    if (!SEV.has(row.severity as Severity)) throw new ConfigError('AS-E003: custom rule severity is invalid.');
    if (row.pattern.length < 4 || row.pattern.length > 80) throw new ConfigError('AS-E003: custom rule pattern must be 4 to 80 characters.');
    return { id: row.id, pattern: row.pattern, severity: row.severity as Severity };
  });
  const aliases: Record<string, string> = {};
  if (raw.aliases !== undefined) {
    if (!isObj(raw.aliases)) throw new ConfigError('AS-E003: aliases must be an object.');
    const keys = Object.keys(raw.aliases);
    if (keys.length > 40) throw new ConfigError('AS-E003: at most 40 aliases.');
    for (const key of keys) {
      const value = raw.aliases[key];
      if (typeof value !== 'string' || key.length > 80 || value.length > 160 || key.includes('..') || value.includes('..')) {
        throw new ConfigError('AS-E003: alias key or value is invalid.');
      }
      aliases[key] = value;
    }
  }
  return { preset, moduleDepth, layers, boundaries, fitness, customRules, aliases };
}

export async function loadConfig(root: string): Promise<{ config: ArchConfig; path?: string; error?: string }> {
  const file = path.join(root, '.archsutra', 'config.json');
  let text: string;
  try {
    text = await readFile(file, 'utf8');
  } catch {
    return { config: DEFAULT_CONFIG };
  }
  if (text.length > 100_000) return { config: DEFAULT_CONFIG, path: file, error: 'AS-E003: config is larger than 100000 bytes.' };
  try {
    return { config: parseConfig(JSON.parse(text) as unknown), path: file };
  } catch (e) {
    const message = e instanceof ConfigError ? e.message : 'AS-E003: config is not valid JSON.';
    return { config: DEFAULT_CONFIG, path: file, error: message };
  }
}
