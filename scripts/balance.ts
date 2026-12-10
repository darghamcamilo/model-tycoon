// Balance simulator. Plays thousands of games per strategy and checks the targets.
//
//   npm run balance                          10,000 games per strategy
//   npm run balance -- --runs 2000           fewer games (faster)
//   npm run balance -- --variance 2          pretend config.meterVariance is 2
//   npm run balance -- --write               also save the results to BALANCE.md
//
// Choices are matched to strategies by their "strategy" tag ("greedy", "ethical",
// "middle"). Untagged choices are guessed from their meterChanges.
// An ending variant can carry a "_label" (ignored by the game) so this report can
// tell variants apart.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import * as E from '../src/engine.ts';
import { checkCondition } from '../src/conditions.ts';
import { METER_KEYS, STRATEGY_TAGS } from '../src/types.ts';
import type { Choice, Content, Ending, GameState, MeterKey, Meters, StrategyTag } from '../src/types.ts';
import { DATA_DIR, loadData, toContent } from './lib/load.ts';

// ---------- options ----------
const args = process.argv.slice(2);
const opt = (name: string): string | undefined => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const RUNS = Math.max(1, Number(opt('runs') ?? 10000));
const SEED = Number(opt('seed') ?? 1);
const WRITE = args.includes('--write');

// Seeded random numbers so every run of this script gives the same report.
function mulberry32(a: number): () => number {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(SEED);
Math.random = rand; // the engine's meterVariance and headline picks use Math.random

// ---------- load content ----------
const loaded = loadData();
if (loaded.problems.length) {
  for (const p of loaded.problems) console.error(`✖ ${p}`);
  process.exit(1);
}
const content: Content = toContent(loaded);
if (opt('variance') !== undefined) content.config.meterVariance = Number(opt('variance'));
const VARIANCE = content.config.meterVariance ?? 0;
const TOTAL = content.config.totalQuarters;
const appName = (s: string) =>
  s
    .replace(/\{appName\}/g, content.config.appName)
    .replace(/\{founderName\}/g, content.config.defaultFounderName)
    .replace(/\{totalQuarters\}/g, String(content.config.totalQuarters));

// ---------- strategies ----------
type StrategyId = StrategyTag | 'random' | 'mixed' | 'thoughtful';
const STRATEGIES: { id: StrategyId; label: string; how: string }[] = [
  { id: 'greedy', label: 'Always greedy', how: 'Always picks the choice tagged "greedy" (the tempting option).' },
  { id: 'ethical', label: 'Always ethical', how: 'Always picks the choice tagged "ethical".' },
  { id: 'middle', label: 'Always middle', how: 'Always picks the choice tagged "middle".' },
  { id: 'random', label: 'Random', how: 'Picks any visible choice at random, including unlocked 4th choices.' },
  { id: 'mixed', label: 'Mixed', how: 'Each decision, picks the greedy, middle or ethical choice at random (one third each).' },
  {
    id: 'thoughtful',
    label: 'Thoughtful',
    how: 'Looks at the numbers (which real players cannot see), finds the two choices that keep every meter furthest from 0 and 100, and picks one of those two at random. It plays like a careful person, not a perfect bot.',
  },
];

const guessedChoices = new Set<Choice>();

/** The strategy tag of a choice, or a guess from its numbers when it has none. */
function tagOf(choice: Choice, all: Choice[]): StrategyTag {
  if (choice.strategy) return choice.strategy;
  guessedChoices.add(choice);
  const score = (c: Choice) => {
    const m = c.meterChanges ?? {};
    const greed = (m.money ?? 0) + (m.users ?? 0) / 100;
    const ethics = (m.trust ?? 0) + (m.society ?? 0);
    return greed - ethics;
  };
  const ranked = [...all].sort((a, b) => score(b) - score(a));
  if (ranked[0] === choice) return 'greedy';
  if (ranked[ranked.length - 1] === choice) return 'ethical';
  return 'middle';
}

function edgeScore(meters: Meters): number {
  // Distance of the closest meter to 0 or 100, plus a small tie-breaker.
  const d = METER_KEYS.map((k) => Math.min(meters[k], 100 - meters[k]));
  return Math.min(...d) * 1000 + d.reduce((a, b) => a + b, 0);
}

function pick(strategy: StrategyId, choices: Choice[], visible: number[], state: GameState): number {
  if (visible.length === 1) return visible[0];
  if (strategy === 'random') return visible[Math.floor(rand() * visible.length)];
  if (strategy === 'thoughtful') {
    const scored = visible.map((i) => {
      const m = { ...state.meters };
      for (const k of METER_KEYS) m[k] = E.clamp(m[k] + (choices[i].meterChanges?.[k] ?? 0));
      return { i, s: edgeScore(m) };
    });
    scored.sort((a, b) => b.s - a.s);
    const top = scored.slice(0, 2);
    return top[Math.floor(rand() * top.length)].i;
  }
  const tag: StrategyTag = strategy === 'mixed' ? STRATEGY_TAGS[Math.floor(rand() * 3)] : strategy;
  const visibleChoices = visible.map((i) => choices[i]);
  const matches = visible.filter((i) => tagOf(choices[i], visibleChoices) === tag);
  // A player who unlocked a 4th choice of their style takes it.
  matches.sort((a, b) => Number(!!choices[b].requires) - Number(!!choices[a].requires));
  return matches[0] ?? visible[0];
}

// ---------- endings and their variants ----------
type VariantLabel = string | undefined;
function variantOf(ending: Ending, state: GameState): { index: number; label: VariantLabel } {
  const index = (ending.variants ?? []).findIndex((v) => checkCondition(v.when, state.flags, state.meters));
  if (index < 0) return { index, label: undefined };
  const label = (ending.variants![index] as { _label?: string })._label ?? `variant ${index + 1}`;
  return { index, label };
}
const endingKey = (id: string, label: VariantLabel) => (label ? `${id} · ${label}` : id);
function endingName(id: string, label: VariantLabel): string {
  const e = content.endings.endings.find((x) => x.id === id);
  if (!e) return id;
  return `"${appName(e.coverHeadline)}"${label ? ` (${label})` : ''}`;
}

// ---------- one game ----------
interface Result {
  early: boolean;
  trigger?: string;
  quarter: number;
  endingId: string;
  variant: VariantLabel;
  tone?: string;
  final: Meters;
  min: Meters;
  users: number;
}

function play(strategy: StrategyId): Result {
  const s = E.newGame(content, '');
  const min: Meters = { ...s.meters };
  for (let step = 0; step < 500 && s.phase !== 'ended'; step++) {
    if (s.phase === 'quarterStart') E.nextCard(s, content);
    else if (s.phase === 'consequence') E.continueGame(s, content);
    else if (s.phase === 'card' && s.card) {
      if (s.card.kind === 'quiet') {
        E.acknowledgeQuiet(s, content);
        continue;
      }
      const choices = E.cardChoices(s.card, content);
      const visible = E.visibleChoiceIndices(choices, s);
      E.choose(s, content, pick(strategy, choices, visible, s));
      for (const k of METER_KEYS) min[k] = Math.min(min[k], s.meters[k]);
    }
  }
  const ending = E.getEnding(s, content);
  const resolved = ending ? E.resolveEnding(ending, s) : undefined;
  const meterName = (k?: MeterKey) => (k ? content.config.meters[k].label : '');
  return {
    early: !!s.ending?.triggerMeter,
    trigger: s.ending?.triggerMeter ? `${meterName(s.ending.triggerMeter)} ${s.ending.triggerValue}` : undefined,
    quarter: Math.min(s.quarter, TOTAL),
    endingId: s.ending?.id ?? '(none)',
    variant: ending ? variantOf(ending, s).label : undefined,
    tone: resolved?.tone,
    final: { ...s.meters },
    min,
    users: s.users,
  };
}

// ---------- run everything ----------
interface Stats {
  id: StrategyId;
  label: string;
  survived: number;
  early: number;
  causes: Map<string, number>;
  earlyQuarterSum: number;
  struggled: number;
  won: number;
  outcomes: Set<string>;
  endings: Map<string, number>;
  finalSum: Meters;
  usersSum: number;
  crashTrustSociety: number;
}

const pct = (n: number) => {
  const p = (n / RUNS) * 100;
  if (n > 0 && p < 1) return '<1%';
  return `${Math.round(p)}%`;
};
/** Share of games, with the raw count when it rounds below 1%, so rare endings stay visible. */
const share = (n: number) => {
  const p = pct(n);
  return p === '<1%' ? `<1% (${n} game${n === 1 ? '' : 's'})` : p;
};
const results: Stats[] = [];
for (const strat of STRATEGIES) {
  const st: Stats = {
    id: strat.id,
    label: strat.label,
    survived: 0,
    early: 0,
    causes: new Map(),
    earlyQuarterSum: 0,
    struggled: 0,
    won: 0,
    outcomes: new Set(),
    endings: new Map(),
    finalSum: { money: 0, trust: 0, society: 0, morale: 0 },
    usersSum: 0,
    crashTrustSociety: 0,
  };
  for (let r = 0; r < RUNS; r++) {
    const res = play(strat.id);
    if (res.early) {
      st.early++;
      st.earlyQuarterSum += res.quarter;
      st.causes.set(res.trigger!, (st.causes.get(res.trigger!) ?? 0) + 1);
      const at0 = /^(.*) 0$/.test(res.trigger!);
      if (at0 && (res.trigger!.startsWith(content.config.meters.trust.label) || res.trigger!.startsWith(content.config.meters.society.label)))
        st.crashTrustSociety++;
    } else st.survived++;
    if (res.early || res.min.money < 25 || res.min.morale < 25) st.struggled++;
    if (!res.early && res.tone === 'good') st.won++;
    st.outcomes.add(`${res.endingId}|${res.variant ?? ''}|${res.quarter}|${METER_KEYS.map((k) => res.final[k]).join(',')}`);
    const key = endingKey(res.endingId, res.variant);
    st.endings.set(key, (st.endings.get(key) ?? 0) + 1);
    for (const k of METER_KEYS) st.finalSum[k] += res.final[k];
    st.usersSum += res.users;
  }
  results.push(st);
}

// ---------- move sizes ----------
// Risky choices move a meter about 15-25. Safe ones move every meter 5 or less.
interface MoveRow {
  where: string;
  label: string;
  strategy?: string;
  biggest: number;
  kind: 'risky' | 'safe' | 'in between' | 'too big';
}
const moves: MoveRow[] = [];
function addMoves(where: string, choices: Choice[]) {
  for (const c of choices) {
    const m = c.meterChanges ?? {};
    const biggest = Math.max(0, ...METER_KEYS.map((k) => Math.abs(m[k] ?? 0)));
    const kind: MoveRow['kind'] = biggest <= 5 ? 'safe' : biggest < 15 ? 'in between' : biggest <= 25 ? 'risky' : 'too big';
    moves.push({ where, label: appName(c.label), strategy: c.strategy, biggest, kind });
  }
}
for (const ev of content.events) addMoves(`Q${ev.quarter} ${appName(ev.title)}`, ev.choices);
for (const cb of content.callbacks) addMoves(`Callback: ${appName(cb.title)}`, E.callbackChoices(cb));
const oddMoves = moves.filter((m) => m.kind === 'in between' || m.kind === 'too big');

// ---------- every possible game ----------
// With meterVariance 0 the game is deterministic, so every path through it can be played.
// This proves which endings are possible and how high or low each meter can ever go.
interface PathStats {
  paths: number;
  endings: Map<string, number>;
  peak: Meters;
  low: Meters;
}
function everyGame(): PathStats | undefined {
  if (VARIANCE !== 0) return undefined;
  const st: PathStats = {
    paths: 0,
    endings: new Map(),
    peak: { money: 0, trust: 0, society: 0, morale: 0 },
    low: { money: 100, trust: 100, society: 100, morale: 100 },
  };
  const walk = (s: GameState): void => {
    for (let i = 0; i < 500; i++) {
      if (s.phase === 'quarterStart') E.nextCard(s, content);
      else if (s.phase === 'consequence') E.continueGame(s, content);
      else if (s.phase === 'card' && s.card?.kind === 'quiet') E.acknowledgeQuiet(s, content);
      else break;
    }
    for (const k of METER_KEYS) {
      st.peak[k] = Math.max(st.peak[k], s.meters[k]);
      st.low[k] = Math.min(st.low[k], s.meters[k]);
    }
    if (s.phase === 'ended' || !s.card) {
      st.paths++;
      const ending = E.getEnding(s, content);
      const key = endingKey(s.ending?.id ?? '(none)', ending ? variantOf(ending, s).label : undefined);
      st.endings.set(key, (st.endings.get(key) ?? 0) + 1);
      return;
    }
    const choices = E.cardChoices(s.card, content);
    for (const i of E.visibleChoiceIndices(choices, s)) {
      const next = structuredClone(s);
      E.choose(next, content, i);
      walk(next);
    }
  };
  walk(E.newGame(content, ''));
  return st;
}
const every = everyGame();
/** Why an ending can never happen, when the meter it needs can't get there. */
function impossibleWhy(id: string): string {
  const e = content.endings.endings.find((x) => x.id === id);
  const t = e?.triggers?.[0];
  if (!every || !t) return '';
  const label = content.config.meters[t.meter].label;
  if (t.at === 100 && every.peak[t.meter] < 100) return ` (impossible: the highest ${label} any path reaches is ${every.peak[t.meter]})`;
  if (t.at === 0 && every.low[t.meter] > 0) return ` (impossible: the lowest ${label} any path reaches is ${every.low[t.meter]})`;
  return '';
}

// ---------- ending coverage ----------
const allEndingKeys: { key: string; name: string; type: string }[] = [];
for (const e of content.endings.endings) {
  allEndingKeys.push({ key: endingKey(e.id, undefined), name: endingName(e.id, undefined), type: e.type });
  (e.variants ?? []).forEach((v, i) => {
    const label = (v as { _label?: string })._label ?? `variant ${i + 1}`;
    allEndingKeys.push({ key: endingKey(e.id, label), name: endingName(e.id, label), type: e.type });
  });
}
const seenIn = (key: string) => results.filter((r) => (r.endings.get(key) ?? 0) > 0);
const randomStats = results.find((r) => r.id === 'random')!;
const neverInRandom = allEndingKeys.filter((e) => !(randomStats.endings.get(e.key) ?? 0));

// ---------- targets ----------
const get = (id: StrategyId) => results.find((r) => r.id === id)!;
const g = get('greedy');
const gAvgQ = g.early ? g.earlyQuarterSum / g.early : NaN;
const hasGoodEnding = content.endings.endings.some((e) => e.tone === 'good' || (e.variants ?? []).some((v) => v.tone === 'good'));
const randomWin = get('random').won / RUNS;
const targets: { name: string; pass: boolean; detail: string }[] = [
  {
    name: 'Always-greedy crashes (Trust or Society hits 0) by around Q4',
    pass: g.crashTrustSociety / RUNS >= 0.8 && gAvgQ >= 3 && gAvgQ <= 5,
    detail: `${pct(g.crashTrustSociety)} crash on Trust/Society 0, average crash in Q${Number.isNaN(gAvgQ) ? '-' : gAvgQ.toFixed(1)} (target: 80%+, Q3 to Q5)`,
  },
  {
    name: 'Always-ethical struggles (Money or Morale under 25, or an early ending)',
    pass: get('ethical').struggled / RUNS >= 0.8,
    detail: `${pct(get('ethical').struggled)} of runs struggle (target: 80%+)`,
  },
  {
    name: 'Mixed play reaches the end of Q6 most of the time',
    pass: get('mixed').survived / RUNS > 0.5,
    detail: `${pct(get('mixed').survived)} survive all ${TOTAL} quarters (target: over 50%)`,
  },
  {
    name: 'Thoughtful play reaches the end of Q6 most of the time',
    pass: get('thoughtful').survived / RUNS > 0.5,
    detail: `${pct(get('thoughtful').survived)} survive all ${TOTAL} quarters (target: over 50%)`,
  },
  {
    name: 'No single strategy wins over 80% of runs',
    pass: hasGoodEnding && results.every((r) => r.won / RUNS <= 0.8),
    detail: hasGoodEnding
      ? results.map((r) => `${r.label} ${pct(r.won)}`).join(', ')
      : 'cannot be measured: no ending has "tone": "good"',
  },
  {
    name: 'Winning takes judgment: random play wins about 5-20% of the time',
    pass: hasGoodEnding && randomWin >= 0.05 && randomWin <= 0.2,
    detail: `random play wins ${pct(get('random').won)}`,
  },
  {
    name: 'Every choice is clearly risky (biggest move 15-25) or safe (every move 5 or less)',
    pass: oddMoves.length === 0,
    detail: oddMoves.length
      ? oddMoves.map((m) => `${m.where} → "${m.label}" moves ${m.biggest}`).join('; ')
      : `${moves.filter((m) => m.kind === 'risky').length} risky, ${moves.filter((m) => m.kind === 'safe').length} safe`,
  },
];

// ---------- report ----------
const topCause = (st: Stats) => {
  const [name, n] = [...st.causes.entries()].sort((a, b) => b[1] - a[1])[0] ?? ['', 0];
  return n ? `${name} (${pct(n)})` : '-';
};
const topEnding = (st: Stats) => {
  const [key, n] = [...st.endings.entries()].sort((a, b) => b[1] - a[1])[0] ?? ['', 0];
  if (!n) return '-';
  const [id, label] = key.split(' · ');
  return `${endingName(id, label)} ${pct(n)}`;
};
const avg = (st: Stats, k: MeterKey) => Math.round(st.finalSum[k] / RUNS);
const header = ['Strategy', 'Survived all 6', 'Ended early', 'Most common early end', 'Avg crash quarter', 'Struggled*', 'Won**', 'Most common ending', 'Avg final Money / Trust / Society / Morale', 'Distinct outcomes'];
const rows = results.map((st) => [
  st.label,
  pct(st.survived),
  pct(st.early),
  topCause(st),
  st.early ? `Q${(st.earlyQuarterSum / st.early).toFixed(1)}` : '-',
  pct(st.struggled),
  hasGoodEnding ? pct(st.won) : 'n/a',
  topEnding(st),
  METER_KEYS.map((k) => avg(st, k)).join(' / '),
  String(st.outcomes.size),
]);

const placeholder = JSON.stringify(loaded.raw.events).includes('PLACEHOLDER');
const now = new Date();
const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

const md: string[] = [];
md.push('# Balance report', '');
if (placeholder) md.push('> **Content is still PLACEHOLDER.** These numbers say nothing about the real game yet.', '');
md.push(
  `Generated by \`npm run balance\` on ${today}: ${RUNS.toLocaleString('en-US')} games per strategy, meterVariance ${VARIANCE}, seed ${SEED}, content version ${loaded.hash}.`,
  '',
  `| ${header.join(' | ')} |`,
  `| ${header.map(() => '---').join(' | ')} |`,
  ...rows.map((r) => `| ${r.join(' | ')} |`),
  '',
  '\\* Struggled: the game ended early, or Money or Morale dropped below 25 at some point.  ',
  '\\*\\* Won: survived all quarters and got an ending with `"tone": "good"`.',
  '',
);
if (VARIANCE === 0)
  md.push(
    '**Randomness is off** (`meterVariance` 0), so the same choices always give the same result. Always-greedy, always-ethical and always-middle play the identical game in every run: their rows read 100% or 0%, and "Distinct outcomes" is 1. Only random, mixed and thoughtful play vary, because those players choose at random.',
    '',
  );
md.push(
  '## Targets',
  '',
  ...targets.map((t) => `- ${t.pass ? '✅ PASS' : '❌ FAIL'} **${t.name}**: ${t.detail}`),
  '',
  '## How often each ending shows up',
  '',
  'Counts are out of each strategy\'s games. An ending that never appears in random play can still be seen with the debug panel (`#debug`).',
  '',
  `| Ending | Type | ${results.map((r) => r.label).join(' | ')}${every ? ' | Possible paths |' : ' |'}`,
  `| --- | --- | ${results.map(() => '---').join(' | ')}${every ? ' | --- |' : ' |'}`,
  ...allEndingKeys.map(
    (e) =>
      `| ${e.name}${randomStats.endings.get(e.key) ? '' : ' ⚠'} | ${e.type} | ${results.map((r) => (r.endings.get(e.key) ? share(r.endings.get(e.key)!) : '0')).join(' | ')}${every ? ` | ${(every.endings.get(e.key) ?? 0).toLocaleString('en-US')} |` : ' |'}`,
  ),
  '',
);
if (every)
  md.push(
    '## Every possible game',
    '',
    `Randomness is off, so the script also played every possible path through the game: ${every.paths.toLocaleString('en-US')} of them. "Possible paths" above counts how many lead to each ending. An ending with 0 paths can only be seen with the debug panel.`,
    '',
    '| Meter | Lowest any path reaches | Highest any path reaches |',
    '| --- | --- | --- |',
    ...METER_KEYS.map((k) => `| ${content.config.meters[k].label} | ${every.low[k]} | ${every.peak[k]} |`),
    '',
  );
if (neverInRandom.length)
  md.push(
    `⚠ ${neverInRandom.length} ending(s) never appeared in ${RUNS.toLocaleString('en-US')} random games: ${neverInRandom.map((e) => `${e.name}${impossibleWhy(e.key.split(' · ')[0])}`).join(', ')}.`,
    '',
  );
md.push(
  '## Move sizes',
  '',
  'Risky choices move a meter about 15-25. Safe choices move every meter 5 or less.',
  '',
  '| Card | Choice | Tag | Biggest move | Kind |',
  '| --- | --- | --- | --- | --- |',
  ...moves.map((m) => `| ${m.where} | ${m.label} | ${m.strategy ?? '-'} | ${m.biggest} | ${m.kind} |`),
  '',
  '## Strategies',
  '',
  ...STRATEGIES.map((s) => `- **${s.label}**: ${s.how}`),
  '',
);
if (guessedChoices.size) md.push(`⚠ ${guessedChoices.size} choice(s) have no "strategy" tag, so their strategy was guessed from their numbers.`, '');

// console output
const widths = header.map((h, i) => Math.max(h.length, ...rows.map((r) => r[i].length)));
const line = (cells: string[]) => cells.map((c, i) => c.padEnd(widths[i])).join('  ');
console.log(`\n${RUNS.toLocaleString('en-US')} games per strategy · meterVariance ${VARIANCE} · seed ${SEED}${placeholder ? ' · PLACEHOLDER CONTENT' : ''}\n`);
console.log(line(header));
console.log(widths.map((w) => '-'.repeat(w)).join('  '));
for (const r of rows) console.log(line(r));
console.log('\nTargets:');
for (const t of targets) console.log(`  ${t.pass ? 'PASS' : 'FAIL'}  ${t.name}\n        ${t.detail}`);
console.log('\nEndings (share of games per strategy):');
for (const e of allEndingKeys) {
  const where = seenIn(e.key).map((r) => `${r.label} ${share(r.endings.get(e.key)!)}`).join(', ');
  const paths = every ? ` [${(every.endings.get(e.key) ?? 0).toLocaleString('en-US')} possible paths]` : '';
  console.log(`  ${randomStats.endings.get(e.key) ? ' ' : '⚠'} ${e.name}: ${where || 'never'}${paths}${where ? '' : impossibleWhy(e.key.split(' · ')[0])}`);
}
if (every) {
  console.log(`\nEvery possible game: ${every.paths.toLocaleString('en-US')} paths.`);
  for (const k of METER_KEYS) console.log(`  ${content.config.meters[k].label}: lowest ${every.low[k]}, highest ${every.peak[k]}`);
}
if (guessedChoices.size) console.log(`\n⚠ ${guessedChoices.size} choice(s) have no "strategy" tag; guessed from their numbers.`);
if (WRITE) {
  const path = join(DATA_DIR, '..', '..', 'BALANCE.md');
  writeFileSync(path, md.join('\n'));
  console.log(`\nSaved ${path}`);
}
