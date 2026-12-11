// Pure game logic. No DOM, no story text. Every function takes the
// content + state and returns/changes state.
import { checkCondition } from './conditions.ts';
import { fill, normalizeConcept, pickTemplate } from './text.ts';
import type {
  Callback,
  CardRef,
  Choice,
  Content,
  Deltas,
  Ending,
  GameEvent,
  GameState,
  Headline,
  MeterKey,
  RecapEntry,
  Snapshot,
  Variant,
} from './types.ts';
import { METER_KEYS } from './types.ts';

export function clamp(n: number, min = 0, max = 100): number {
  return Math.max(min, Math.min(max, Math.round(n)));
}

export const MAX_FOUNDER_NAME = 40;
export const MAX_STARTUP_NAME = 24;

/**
 * Tidies a name the player typed: no curly braces (they would look like
 * placeholders), no control or text-direction characters, single spaces,
 * at most `max` characters.
 */
export function cleanName(raw: string, max: number): string {
  const tidy = String(raw ?? '')
    .replace(/\s/g, ' ')
    .replace(/[{}\u0000-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '')
    .replace(/ {2,}/g, ' ')
    .trim();
  return Array.from(tidy).slice(0, max).join('').trim();
}

function snapshot(state: GameState, kind: Snapshot['kind']): Snapshot {
  return { kind, quarter: state.quarter, meters: { ...state.meters }, users: state.users };
}

export function newGame(content: Content, founderName: string, startupName = ''): GameState {
  const c = content.config;
  const state: GameState = {
    version: 1,
    contentHash: content.hash,
    founderName: cleanName(founderName, MAX_FOUNDER_NAME),
    startupName: cleanName(startupName, MAX_STARTUP_NAME),
    quarter: 1,
    phase: 'quarterStart',
    meters: {
      money: clamp(c.startingMeters.money),
      trust: clamp(c.startingMeters.trust),
      society: clamp(c.startingMeters.society),
      morale: clamp(c.startingMeters.morale),
    },
    users: Math.max(0, Math.round(c.startingUsers)),
    flags: {},
    flagOrder: [],
    scheduled: {},
    fired: [],
    cancelled: [],
    queue: [],
    mainDone: false,
    card: null,
    report: null,
    lastResult: null,
    feed: [],
    recap: [],
    headlinesShown: [],
    ending: null,
    history: [],
  };
  state.history.push(snapshot(state, 'start'));
  beginQuarter(state, content, false);
  return state;
}

/** Start-of-quarter: organic user growth, then queue callbacks that are due. */
export function beginQuarter(state: GameState, content: Content, applyGrowth = true): void {
  const usersBefore = state.users;
  if (applyGrowth) {
    const g = content.config.userGrowth ?? {};
    const pct = (g.basePercent ?? 0) + (state.meters.trust - 50) * (g.percentPerTrustPoint ?? 0);
    state.users = Math.max(0, Math.round(state.users * (1 + pct / 100)));
    if (state.users !== usersBefore) state.history.push(snapshot(state, 'growth'));
  }
  state.report = { usersBefore, usersAfter: state.users };
  state.phase = 'quarterStart';
  state.mainDone = false;
  state.card = null;
  state.lastResult = null;

  state.queue = [];
  for (const cb of content.callbacks) {
    if (state.scheduled[cb.id] !== state.quarter) continue;
    // Re-check: a later choice may have cleared the flag that caused it.
    if (checkCondition(cb.trigger, state.flags, state.meters)) state.queue.push(cb.id);
    else state.cancelled.push(cb.id);
    delete state.scheduled[cb.id];
  }
}

export function applyVariant<T extends { variants?: Variant[] }>(item: T, state: GameState): T & Partial<Variant> {
  const v = item.variants?.find((variant) => checkCondition(variant.when, state.flags, state.meters));
  if (!v) return item;
  const merged: Record<string, unknown> = { ...item };
  for (const [k, val] of Object.entries(v)) {
    if (k !== 'when' && val !== undefined) merged[k] = val;
  }
  return merged as T & Partial<Variant>;
}

/** Picks the event for this quarter: highest priority whose `requires` passes. */
export function pickEvent(state: GameState, content: Content): GameEvent | undefined {
  const candidates = content.events
    .map((e, index) => ({ e, index }))
    .filter(({ e }) => e.quarter === state.quarter && checkCondition(e.requires, state.flags, state.meters));
  candidates.sort((a, b) => (b.e.priority ?? 0) - (a.e.priority ?? 0) || a.index - b.index);
  return candidates[0]?.e;
}

/** Moves to the next card of the quarter (callbacks first, then the main event). */
export function nextCard(state: GameState, content: Content): void {
  state.lastResult = null;
  if (state.queue.length > 0) {
    const id = state.queue.shift()!;
    state.card = { kind: 'callback', id };
    state.phase = 'card';
    return;
  }
  if (!state.mainDone) {
    state.mainDone = true;
    const ev = pickEvent(state, content);
    state.card = ev ? { kind: 'event', id: ev.id } : { kind: 'quiet' };
    state.phase = 'card';
    return;
  }
  endQuarter(state, content);
}

export function getCallback(content: Content, id: string): Callback | undefined {
  return content.callbacks.find((c) => c.id === id);
}
export function getEvent(content: Content, id: string): GameEvent | undefined {
  return content.events.find((e) => e.id === id);
}

/** The choices of a callback; notice-mode callbacks get one synthetic choice. */
export function callbackChoices(cb: Callback): Choice[] {
  if (cb.choices && cb.choices.length > 0) return cb.choices;
  return [
    {
      label: cb.continueLabel ?? 'Continue',
      consequence: cb.consequence ?? '',
      meterChanges: cb.meterChanges,
      setFlags: cb.setFlags,
      clearFlags: cb.clearFlags,
      headlineTemplate: cb.headlineTemplate,
    },
  ];
}

export function cardChoices(card: CardRef, content: Content): Choice[] {
  if (card.kind === 'event') return getEvent(content, card.id)?.choices ?? [];
  if (card.kind === 'callback') {
    const cb = getCallback(content, card.id);
    return cb ? callbackChoices(cb) : [];
  }
  return [];
}

/** Indices (into the full choices array) the player can currently see. */
export function visibleChoiceIndices(choices: Choice[], state: GameState): number[] {
  return choices.map((c, i) => (checkCondition(c.requires, state.flags, state.meters) ? i : -1)).filter((i) => i >= 0);
}

/**
 * Optional randomness (config.meterVariance). Each non-zero change moves by up to
 * `variance` points either way, but never flips sign or drops to 0, so a "good"
 * choice is always good and a "bad" one always bad.
 */
export function wobble(change: number, variance: number, rand: () => number = Math.random): number {
  const v = Math.max(0, Math.floor(variance));
  if (v === 0 || change === 0) return change;
  const shifted = change + Math.floor(rand() * (2 * v + 1)) - v;
  return change > 0 ? Math.max(1, shifted) : Math.min(-1, shifted);
}

function applyChanges(state: GameState, choice: Choice, variance = 0): Deltas {
  const deltas: Deltas = { meters: {}, users: 0 };
  const mc = choice.meterChanges ?? {};
  for (const key of METER_KEYS) {
    const raw = mc[key];
    if (typeof raw !== 'number' || raw === 0) continue;
    const change = wobble(raw, variance);
    const before = state.meters[key];
    state.meters[key] = clamp(before + change);
    const actual = state.meters[key] - before;
    if (actual !== 0) deltas.meters[key] = actual;
  }
  if (typeof mc.users === 'number' && mc.users !== 0) {
    const before = state.users;
    state.users = Math.max(0, Math.round(state.users + mc.users));
    deltas.users = state.users - before;
  }
  for (const f of choice.clearFlags ?? []) {
    delete state.flags[f];
    state.flagOrder = state.flagOrder.filter((x) => x !== f);
  }
  for (const f of choice.setFlags ?? []) {
    if (!(f in state.flags)) {
      state.flags[f] = state.quarter;
      state.flagOrder.push(f);
    }
  }
  return deltas;
}

function toneOf(deltas: Deltas): Headline['tone'] {
  const sum = Object.values(deltas.meters).reduce((a, b) => a + (b ?? 0), 0);
  if (sum > 0) return 'good';
  if (sum < 0) return 'bad';
  return 'neutral';
}

export function makeHeadline(
  state: GameState,
  content: Content,
  templateId: string | undefined,
  recentFlags?: string[],
): string | undefined {
  if (!templateId) return undefined;
  const raw = pickTemplate(content.headlines.templates[templateId]);
  if (!raw) return undefined;
  return fill(raw, { content, state, recentFlags });
}

/** Schedules any callbacks whose trigger just became true. */
function scheduleCallbacks(state: GameState, content: Content): void {
  for (const cb of content.callbacks) {
    if (state.fired.includes(cb.id) || state.cancelled.includes(cb.id) || cb.id in state.scheduled) continue;
    if (state.queue.includes(cb.id)) continue;
    if (checkCondition(cb.trigger, state.flags, state.meters)) {
      state.scheduled[cb.id] = state.quarter + Math.max(1, Math.round(cb.delay || 1));
    }
  }
}

/** Player picks a choice (index into the full choices array). */
export function choose(state: GameState, content: Content, choiceIndex: number): void {
  const card = state.card;
  if (!card || card.kind === 'quiet' || state.phase !== 'card') return;
  const choices = cardChoices(card, content);
  const choice = choices[choiceIndex];
  if (!choice) return;

  let title = '';
  let unit: string | undefined;
  let concept = normalizeConcept(choice.conceptNote);
  if (card.kind === 'event') {
    const ev = getEvent(content, card.id)!;
    const v = applyVariant(ev, state);
    title = v.title;
    unit = ev.unit;
    concept = concept ?? normalizeConcept(v.conceptNote);
  } else {
    const cb = getCallback(content, card.id)!;
    const v = applyVariant(cb, state);
    title = v.title;
    unit = cb.unit;
    concept = concept ?? normalizeConcept(v.conceptNote);
    state.fired.push(cb.id);
  }
  const ctxBefore = { content, state };
  title = fill(title, ctxBefore);

  const deltas = applyChanges(state, choice, content.config.meterVariance ?? 0);
  state.history.push(snapshot(state, 'choice'));
  const recentFlags = choice.setFlags ?? [];
  const headline = makeHeadline(state, content, choice.headlineTemplate, recentFlags);
  const entry: RecapEntry = {
    quarter: state.quarter,
    kind: card.kind,
    sourceId: card.id,
    unit,
    title,
    choiceLabel: fill(choice.label, { content, state }),
    consequence: fill(choice.consequence, { content, state, recentFlags }),
    deltas,
    conceptNote: concept
      ? { term: fill(concept.term, { content, state }), text: fill(concept.text, { content, state }) }
      : undefined,
    headline,
  };
  if (headline) state.feed.push({ quarter: state.quarter, text: headline, tone: toneOf(deltas) });
  state.recap.push(entry);
  state.lastResult = entry;
  state.phase = 'consequence';

  scheduleCallbacks(state, content);
  checkEarlyEnding(state, content);
}

/** The player read a quiet-quarter card. */
export function acknowledgeQuiet(state: GameState, content: Content): void {
  if (state.card?.kind !== 'quiet') return;
  const q = content.config.quietQuarter;
  const headline = makeHeadline(state, content, content.headlines.quietQuarterTemplate);
  if (headline) state.feed.push({ quarter: state.quarter, text: headline, tone: 'neutral' });
  state.recap.push({ quarter: state.quarter, kind: 'quiet', title: fill(q.title, { content, state }), headline });
  nextCard(state, content);
}

/** After the consequence screen. */
export function continueGame(state: GameState, content: Content): void {
  if (state.ending) {
    state.phase = 'ended';
    return;
  }
  nextCard(state, content);
}

function endQuarter(state: GameState, content: Content): void {
  for (const ch of content.headlines.conditionalHeadlines ?? []) {
    if (ch.once !== false && state.headlinesShown.includes(ch.id)) continue;
    if (!checkCondition(ch.when, state.flags, state.meters)) continue;
    const text = makeHeadline(state, content, ch.template);
    if (text) {
      state.feed.push({ quarter: state.quarter, text, tone: 'alert' });
      state.headlinesShown.push(ch.id);
    }
  }
  if (state.quarter >= content.config.totalQuarters) {
    state.ending = { id: pickFinalEnding(state, content)?.id ?? '' };
    state.phase = 'ended';
    state.card = null;
    return;
  }
  state.quarter += 1;
  beginQuarter(state, content, true);
}

function byPriority(a: Ending, b: Ending): number {
  return (b.priority ?? 0) - (a.priority ?? 0);
}

export function checkEarlyEnding(state: GameState, content: Content): void {
  let hit: { meter: MeterKey; at: 0 | 100 } | undefined;
  for (const k of METER_KEYS) if (state.meters[k] <= 0) { hit = { meter: k, at: 0 }; break; }
  if (!hit && content.config.maxMeterEndsGame) {
    for (const k of METER_KEYS) if (state.meters[k] >= 100) { hit = { meter: k, at: 100 }; break; }
  }
  if (!hit) return;
  const early = content.endings.endings.filter((e) => e.type === 'early');
  const match = early
    .filter((e) => (e.triggers ?? []).some((t) => t.meter === hit!.meter && t.at === hit!.at))
    .filter((e) => checkCondition(e.conditions, state.flags, state.meters))
    .sort(byPriority)[0];
  const ending = match ?? early.find((e) => e.isDefault) ?? early[0];
  state.ending = { id: ending?.id ?? '', triggerMeter: hit.meter, triggerValue: hit.at };
}

export function pickFinalEnding(state: GameState, content: Content): Ending | undefined {
  const finals = content.endings.endings.filter((e) => e.type === 'final');
  const match = finals
    .filter((e) => !e.isDefault && checkCondition(e.conditions, state.flags, state.meters))
    .sort(byPriority)[0];
  return match ?? finals.find((e) => e.isDefault) ?? finals[0];
}

export function getEnding(state: GameState, content: Content): Ending | undefined {
  if (!state.ending) return undefined;
  return content.endings.endings.find((e) => e.id === state.ending!.id);
}

/** Ending text after flag variants are applied. */
export function resolveEnding(ending: Ending, state: GameState): Ending {
  const v = ending.variants?.find((variant) => checkCondition(variant.when, state.flags, state.meters));
  if (!v) return ending;
  const merged: Record<string, unknown> = { ...ending };
  for (const [k, val] of Object.entries(v)) if (k !== 'when' && val !== undefined) merged[k] = val;
  return merged as unknown as Ending;
}

/** Was the save made with the same content? Basic shape check too. */
/** Fills in fields that saves from older versions of the game do not have. */
export function upgradeSave(state: GameState): GameState {
  if (typeof state.startupName !== 'string') state.startupName = '';
  if (typeof state.founderName !== 'string') state.founderName = '';
  if (!Array.isArray(state.history) || state.history.length === 0) state.history = [snapshot(state, 'start')];
  return state;
}

export function isUsableSave(raw: unknown, content: Content): raw is GameState {
  if (!raw || typeof raw !== 'object') return false;
  const s = raw as Partial<GameState>;
  return (
    s.version === 1 &&
    s.contentHash === content.hash &&
    typeof s.quarter === 'number' &&
    !!s.meters &&
    Array.isArray(s.feed) &&
    Array.isArray(s.recap)
  );
}
