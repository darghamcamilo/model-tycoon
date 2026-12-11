import type { ConceptNote, Content, GameState, MeterKey, TemplateValue } from './types.ts';
import { METER_KEYS } from './types.ts';

export interface FillContext {
  content: Content;
  state: GameState;
  /** flags set by the choice that produced this text */
  recentFlags?: string[];
  triggerMeter?: MeterKey;
  triggerValue?: number;
}

export const KNOWN_PLACEHOLDERS = [
  'appName',
  'founderName',
  'users',
  'quarter',
  'totalQuarters',
  'flag_description',
  'triggerMeter',
  'triggerValue',
];

export function formatNumber(n: number): string {
  return Math.round(n).toLocaleString('en-US');
}

/** The startup's name: the one the player typed, or config.json's appName. */
export function startupName(content: Content, state: GameState | null | undefined): string {
  return state?.startupName || content.config.appName;
}

/** The founder's name: the one the player typed, or the default, whose {appName} becomes the startup's name. */
export function founderName(content: Content, state: GameState | null | undefined): string {
  return state?.founderName || content.config.defaultFounderName.replace(/\{appName\}/g, () => startupName(content, state));
}

function describeFlag(content: Content, flag: string): string {
  return content.headlines.flagDescriptions[flag] ?? flag.replace(/_/g, ' ');
}

/**
 * Replaces {placeholders} in content text.
 * {appName} {founderName} {users} {quarter} {totalQuarters}
 * {flag_description}  description of the flags the last choice set (or the latest flag set)
 * {flag:some_flag}    description of one specific flag
 * {meter:trust}       current value of a meter
 * {triggerMeter} {triggerValue}  (early endings only)
 */
export function fill(text: string, ctx: FillContext): string {
  const { content, state } = ctx;
  return text.replace(/\{([a-zA-Z_]+)(?::([a-zA-Z0-9_\-]+))?\}/g, (match, key: string, arg?: string) => {
    switch (key) {
      case 'appName':
        return startupName(content, state);
      case 'founderName':
        return founderName(content, state);
      case 'users':
        return formatNumber(state.users);
      case 'quarter':
        return String(Math.min(state.quarter, content.config.totalQuarters));
      case 'totalQuarters':
        return String(content.config.totalQuarters);
      case 'flag_description': {
        const flags =
          ctx.recentFlags && ctx.recentFlags.length > 0
            ? ctx.recentFlags
            : state.flagOrder.length > 0
              ? [state.flagOrder[state.flagOrder.length - 1]]
              : [];
        return flags.map((f) => describeFlag(content, f)).join(' and ');
      }
      case 'flag':
        return arg ? describeFlag(content, arg) : match;
      case 'meter':
        if (arg && (METER_KEYS as string[]).includes(arg)) return String(state.meters[arg as MeterKey]);
        return match;
      case 'triggerMeter':
        return ctx.triggerMeter ? content.config.meters[ctx.triggerMeter].label : match;
      case 'triggerValue':
        return ctx.triggerValue !== undefined ? String(ctx.triggerValue) : match;
      default:
        return match;
    }
  });
}

export function pickTemplate(value: TemplateValue | undefined): string | undefined {
  if (value === undefined) return undefined;
  if (Array.isArray(value)) {
    if (value.length === 0) return undefined;
    return value[Math.floor(Math.random() * value.length)];
  }
  return value;
}

/** Splits text on blank lines into paragraphs. */
export function paragraphs(text: string | string[]): string[] {
  const list = Array.isArray(text) ? text : [text];
  return list
    .flatMap((t) => String(t).split(/\n\s*\n/))
    .map((p) => p.trim())
    .filter(Boolean);
}

export function normalizeConcept(note: ConceptNote | string | undefined): ConceptNote | undefined {
  if (!note) return undefined;
  if (typeof note === 'string') return { term: '', text: note };
  return note;
}
