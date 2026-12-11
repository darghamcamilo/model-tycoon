// Reads public/data/*.json for the Node scripts (validate, balance, tests).
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Content } from '../../src/types.ts';
import type { RawContent } from '../../src/validate.ts';

export const DATA_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'public', 'data');
const FILES = ['config', 'events', 'callbacks', 'headlines', 'endings', 'credits'] as const;

export interface Loaded {
  raw: RawContent;
  problems: string[];
  hash: string;
}

function hashString(s: string): string {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

export function loadData(): Loaded {
  const parsed: Record<string, unknown> = {};
  const problems: string[] = [];
  const texts: string[] = [];
  for (const name of FILES) {
    const path = join(DATA_DIR, `${name}.json`);
    let text = '';
    try {
      text = readFileSync(path, 'utf8');
    } catch {
      problems.push(`${name}.json is missing (${path})`);
      continue;
    }
    texts.push(text);
    try {
      parsed[name] = JSON.parse(text);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      const pos = /position (\d+)/.exec(msg);
      const line = pos ? text.slice(0, Number(pos[1])).split('\n').length : undefined;
      problems.push(
        `${name}.json is not valid JSON${line ? ` (around line ${line})` : ''}: ${msg}\n` +
          '  Common causes: a missing comma, a trailing comma before } or ], or "smart quotes" instead of straight quotes.',
      );
    }
  }
  const events = parsed.events as { events?: unknown } | undefined;
  const callbacks = parsed.callbacks as { callbacks?: unknown } | undefined;
  return {
    raw: {
      config: parsed.config,
      events: events?.events ?? parsed.events,
      callbacks: callbacks?.callbacks ?? [],
      headlines: parsed.headlines,
      endings: parsed.endings,
      credits: parsed.credits,
    },
    problems,
    hash: hashString(texts.join('\u0000')),
  };
}

export function toContent(l: Loaded): Content {
  return {
    config: l.raw.config as Content['config'],
    events: (Array.isArray(l.raw.events) ? l.raw.events : []) as Content['events'],
    callbacks: (Array.isArray(l.raw.callbacks) ? l.raw.callbacks : []) as Content['callbacks'],
    headlines: l.raw.headlines as Content['headlines'],
    endings: l.raw.endings as Content['endings'],
    credits: l.raw.credits as Content['credits'],
    hash: l.hash,
  };
}
