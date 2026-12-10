import type { Content } from './types.ts';

const FILES = ['config', 'events', 'callbacks', 'headlines', 'endings', 'credits'] as const;

export class ContentError extends Error {
  file: string;
  constructor(file: string, message: string) {
    super(message);
    this.file = file;
  }
}

function hashString(s: string): string {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

/** Turns "Unexpected token } in JSON at position 812" into a line number. */
function describeJsonError(text: string, err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  const m = /position (\d+)/.exec(msg);
  if (m) {
    const pos = Number(m[1]);
    const line = text.slice(0, pos).split('\n').length;
    return `${msg} (around line ${line})`;
  }
  return msg;
}

export async function loadContent(): Promise<Content> {
  const base = import.meta.env.BASE_URL;
  const texts = await Promise.all(
    FILES.map(async (name) => {
      const url = `${base}data/${name}.json`;
      let res: Response;
      try {
        res = await fetch(url, { cache: 'no-cache' });
      } catch {
        throw new ContentError(`${name}.json`, 'Could not download this file.');
      }
      if (!res.ok) throw new ContentError(`${name}.json`, `File not found (HTTP ${res.status}).`);
      return res.text();
    }),
  );
  const parsed: Record<string, unknown> = {};
  FILES.forEach((name, i) => {
    try {
      parsed[name] = JSON.parse(texts[i]);
    } catch (err) {
      throw new ContentError(`${name}.json`, describeJsonError(texts[i], err));
    }
  });
  const events = parsed.events as { events?: unknown };
  const callbacks = parsed.callbacks as { callbacks?: unknown };
  return {
    config: parsed.config as Content['config'],
    events: (Array.isArray(events?.events) ? events.events : []) as Content['events'],
    callbacks: (Array.isArray(callbacks?.callbacks) ? callbacks.callbacks : []) as Content['callbacks'],
    headlines: parsed.headlines as Content['headlines'],
    endings: parsed.endings as Content['endings'],
    credits: parsed.credits as Content['credits'],
    hash: hashString(texts.join('\u0000')),
  };
}
