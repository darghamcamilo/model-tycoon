// Balance simulator. Plays thousands of games per strategy and checks the targets.
//
//   npm run balance                          10,000 games per strategy
//   npm run balance -- --runs 2000           fewer games (faster)
//   npm run balance -- --variance 2          pretend config.meterVariance is 2
//   npm run balance -- --write               also save the results to BALANCE.md
//
// Choices are matched to strategies by their "strategy" tag ("greedy", "ethical",
// "middle"). Untagged choices are guessed from their meterChanges.
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import * as E from '../src/engine.ts';
import { METER_KEYS, STRATEGY_TAGS } from '../src/types.ts';
import type { Choice, Content, GameState, MeterKey, Meters, StrategyTag } from '../src/types.ts';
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
    how: 'Picks the visible choice that keeps every meter furthest from 0 and 100. It peeks at the numbers, so it plays better than a real student can.',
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
    let best = visible[0];
    let bestScore = -Infinity;
    for (const i of visible) {
      const m = { ...state.meters };
      for (const k of METER_KEYS) m[k] = E.clamp(m[k] + (choices[i].meterChanges?.[k] ?? 0));
      const s = edgeScore(m);
      if (s > bestScore) {
        bestScore = s;
        best = i;
      }
    }
    return best;
  }
  const tag: StrategyTag = strategy === 'mixed' ? STRATEGY_TAGS[Math.floor(rand() * 3)] : strategy;
  const visibleChoices = visible.map((i) => choices[i]);
  const matches = visible.filter((i) => tagOf(choices[i], visibleChoices) === tag);
  // A player who unlocked a 4th choice of their style takes it.
  matches.sort((a, b) => Number(!!choices[b].requires) - Number(!!choices[a].requires));
  return matches[0] ?? visible[0];
}

// ---------- one game ----------
interface Result {
  early: boolean;
  trigger?: string;
  quarter: number;
  endingId: string;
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
  const meterName = (k?: MeterKey) => (k ? content.config.meters[k].label : '');
  return {
    early: !!s.ending?.triggerMeter,
    trigger: s.ending?.triggerMeter ? `${meterName(s.ending.triggerMeter)} ${s.ending.triggerValue}` : undefined,
    quarter: Math.min(s.quarter, TOTAL),
    endingId: s.ending?.id ?? '(none)',
    tone: ending?.tone,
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

const pct = (n: number) => `${Math.round((n / RUNS) * 100)}%`;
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
      if (/^(.*) 0$/.test(res.trigger!) && (res.trigger!.startsWith(content.config.meters.trust.label) || res.trigger!.startsWith(content.config.meters.society.label)))
        st.crashTrustSociety++;
    } else st.survived++;
    if (res.early || res.min.money < 25 || res.min.morale < 25) st.struggled++;
    if (!res.early && res.tone === 'good') st.won++;
    st.outcomes.add(`${res.endingId}|${res.quarter}|${METER_KEYS.map((k) => res.final[k]).join(',')}`);
    st.endings.set(res.endingId, (st.endings.get(res.endingId) ?? 0) + 1);
    for (const k of METER_KEYS) st.finalSum[k] += res.final[k];
    st.usersSum += res.users;
  }
  results.push(st);
}

// ---------- targets ----------
const get = (id: StrategyId) => results.find((r) => r.id === id)!;
const g = get('greedy');
const gAvgQ = g.early ? g.earlyQuarterSum / g.early : NaN;
const hasGoodEnding = content.endings.endings.some((e) => e.tone === 'good');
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
];

// ---------- report ----------
const topCause = (st: Stats) => {
  const [name, n] = [...st.causes.entries()].sort((a, b) => b[1] - a[1])[0] ?? ['', 0];
  return n ? `${name} (${pct(n)})` : '-';
};
const avg = (st: Stats, k: MeterKey) => Math.round(st.finalSum[k] / RUNS);
const header = ['Strategy', 'Survived all 6', 'Ended early', 'Most common early end', 'Avg crash quarter', 'Struggled*', 'Won**', 'Avg final Money / Trust / Society / Morale', 'Distinct outcomes'];
const rows = results.map((st) => [
  st.label,
  pct(st.survived),
  pct(st.early),
  topCause(st),
  st.early ? `Q${(st.earlyQuarterSum / st.early).toFixed(1)}` : '-',
  pct(st.struggled),
  hasGoodEnding ? pct(st.won) : 'n/a',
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
  '## Targets',
  '',
  ...targets.map((t) => `- ${t.pass ? '✅ PASS' : '❌ FAIL'} **${t.name}**: ${t.detail}`),
  '',
  '## Strategies',
  '',
  ...STRATEGIES.map((s) => `- **${s.label}**: ${s.how}`),
  '',
);
if (VARIANCE === 0)
  md.push(
    'With `meterVariance` at 0 the game has no randomness, so the always-greedy, always-ethical, always-middle and thoughtful strategies play the same game every time (see "Distinct outcomes"). Only random and mixed play vary.',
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
if (guessedChoices.size) console.log(`\n⚠ ${guessedChoices.size} choice(s) have no "strategy" tag; guessed from their numbers.`);
for (const st of results) {
  const ends = [...st.endings.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id, n]) => `${id} ${pct(n)}`).join(', ');
  console.log(`  ${st.label.padEnd(15)} endings: ${ends}`);
}
if (WRITE) {
  const path = join(DATA_DIR, '..', '..', 'BALANCE.md');
  writeFileSync(path, md.join('\n'));
  console.log(`\nSaved ${path}`);
}
