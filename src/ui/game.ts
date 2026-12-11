import { ctx, navigate, registerScreen, saveGame, setKeyHandler } from './app.ts';
import { announce, button, focusHeading, h, icon, paras, safeColor } from './dom.ts';
import { cardArt } from './art.ts';
import { confirmDialog, openSettings } from './screens.ts';
import {
  acknowledgeQuiet,
  applyVariant,
  callbackChoices,
  choose,
  continueGame,
  getCallback,
  getEvent,
  newGame,
  nextCard,
  visibleChoiceIndices,
} from '../engine.ts';
import { fill, formatNumber, paragraphs, startupName } from '../text.ts';
import { settings } from '../settings.ts';
import type { Choice, Deltas, GameState, MeterKey, RecapEntry } from '../types.ts';
import { METER_KEYS } from '../types.ts';

interface Spark {
  box: HTMLElement;
  line: SVGPolylineElement;
  area: SVGPathElement;
  dot: HTMLElement;
  /** Screen-reader copy of the trend, since the chart itself is hidden from them. */
  text: HTMLElement;
  points: number;
}
interface MeterEls {
  card: HTMLElement;
  value: HTMLElement;
  fill: HTMLElement;
  bar: HTMLElement;
  delta: HTMLElement;
  spark: Spark;
}
let meterEls: Record<MeterKey, MeterEls>;
let usersEls: { value: HTMLElement; delta: HTMLElement; spark: Spark };
let stage: HTMLElement;
let feedList: HTMLElement;
let feedCount: HTMLElement;
let progress: HTMLElement;
let shown = { meters: { money: 0, trust: 0, society: 0, morale: 0 } as Record<MeterKey, number>, users: 0 };
let feedRendered = 0;

const S = () => ctx.state!;
const C = () => ctx.content;
const t = (text: string, recentFlags?: string[]) => fill(text, { content: C(), state: S(), recentFlags });

// ---------- number animation ----------
function animateNumber(el: HTMLElement, from: number, to: number, format: (n: number) => string): void {
  if (settings.reducedMotion || from === to) {
    el.textContent = format(to);
    return;
  }
  const start = performance.now();
  const dur = 700;
  const step = (now: number) => {
    const p = Math.min(1, (now - start) / dur);
    const eased = 1 - Math.pow(1 - p, 3);
    el.textContent = format(from + (to - from) * eased);
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function setDelta(el: HTMLElement, value: number | undefined, format: (n: number) => string = (n) => String(n)): void {
  el.className = 'delta';
  if (!value) {
    el.textContent = '';
    return;
  }
  el.textContent = (value > 0 ? '+' : '−') + format(Math.abs(value));
  void el.offsetWidth; // restart CSS animation
  el.classList.add(value > 0 ? 'up' : 'down', 'pop');
}

// ---------- trend lines (sparklines) ----------
const SVG_NS = 'http://www.w3.org/2000/svg';
const VB_H = 40; // viewBox is 100 wide, 40 tall; the chart stretches to fit its box
const PAD = 3;

function svg<K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  return el;
}

/** y position in the viewBox for a value between 0 and max. */
function yFor(v: number, max: number): number {
  return PAD + (1 - Math.max(0, Math.min(max, v)) / max) * (VB_H - 2 * PAD);
}

/** A meter's chart has a fixed 0-100 scale with the same danger zones as the bar; the users chart scales to fit. */
function buildSpark(kind: 'meter' | 'users'): Spark {
  const chart = svg('svg', { viewBox: `0 0 100 ${VB_H}`, preserveAspectRatio: 'none', focusable: 'false' });
  if (kind === 'meter') {
    const low = yFor(15, 100);
    chart.append(svg('rect', { class: 'spark-zone', x: 0, y: low, width: 100, height: VB_H - low }));
    if (C().config.maxMeterEndsGame) chart.append(svg('rect', { class: 'spark-zone', x: 0, y: 0, width: 100, height: yFor(85, 100) }));
  }
  const area = svg('path', { class: 'spark-area', d: '' });
  const line = svg('polyline', { class: 'spark-line', points: '' });
  chart.append(area, line);
  const dot = h('span', { class: 'spark-dot' });
  const box = h('span', { class: 'spark', attrs: { 'aria-hidden': 'true' } }, chart, dot);
  return { box, line, area, dot, text: h('span', { class: 'sr-only' }), points: 0 };
}

function drawSpark(sp: Spark, values: number[], max: number, describe: string): void {
  const vals = values.length === 1 ? [values[0], values[0]] : values; // one point: a flat line for "no change yet"
  const pts = vals.map((v, i) => [(i / (vals.length - 1)) * 100, yFor(v, max)]);
  const coords = pts.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`);
  sp.line.setAttribute('points', coords.join(' '));
  sp.area.setAttribute('d', `M0,${VB_H} L${coords.join(' L')} L100,${VB_H} Z`);
  const [lx, ly] = pts[pts.length - 1];
  sp.dot.style.left = `${lx}%`;
  sp.dot.style.top = `${(ly / VB_H) * 100}%`;
  if (values.length > sp.points && sp.points > 0) {
    sp.dot.classList.remove('pop');
    void sp.dot.offsetWidth; // restart the CSS animation
    sp.dot.classList.add('pop');
  }
  sp.points = values.length;
  sp.text.textContent = describe;
}

/** Oldest first. Meters skip growth snapshots (only users change then). The live value is added if it moved since. */
function series(pick: (s: GameState['history'][number]) => number, live: number, skipGrowth: boolean): number[] {
  const hist = (S().history ?? []).filter((x) => !(skipGrowth && x.kind === 'growth')).map(pick);
  if (hist.length === 0 || hist[hist.length - 1] !== live) hist.push(live);
  return hist;
}

function updateSparks(): void {
  const st = S();
  const cfg = C().config;
  for (const k of METER_KEYS) {
    const vals = series((x) => x.meters[k], st.meters[k], true);
    drawSpark(meterEls[k].spark, vals, 100, `${cfg.meters[k].label} so far: ${vals.join(', ')}.`);
  }
  const users = series((x) => x.users, st.users, false);
  drawSpark(usersEls.spark, users, Math.max(1, ...users) * 1.15, `${cfg.usersLabel} so far: ${users.map(formatNumber).join(', ')}.`);
}

function isDanger(v: number): boolean {
  return v <= 15 || (C().config.maxMeterEndsGame && v >= 85);
}

function updateDashboard(deltas?: Deltas): void {
  const st = S();
  for (const k of METER_KEYS) {
    const els = meterEls[k];
    const v = st.meters[k];
    animateNumber(els.value, shown.meters[k], v, (n) => String(Math.round(n)));
    els.fill.style.width = `${v}%`;
    els.bar.setAttribute('aria-valuenow', String(v));
    els.bar.setAttribute('aria-valuetext', `${C().config.meters[k].label}: ${v} out of 100`);
    els.card.classList.toggle('danger', isDanger(v));
    setDelta(els.delta, deltas?.meters[k]);
    shown.meters[k] = v;
  }
  animateNumber(usersEls.value, shown.users, st.users, (n) => formatNumber(n));
  setDelta(usersEls.delta, deltas?.users, formatNumber);
  shown.users = st.users;
  updateSparks();
}

function describeDeltas(d: Deltas): string {
  const parts: string[] = [];
  for (const k of METER_KEYS) {
    const v = d.meters[k];
    if (v) parts.push(`${C().config.meters[k].label} ${v > 0 ? 'up' : 'down'} ${Math.abs(v)}`);
  }
  if (d.users) parts.push(`${C().config.usersLabel} ${d.users > 0 ? 'up' : 'down'} ${formatNumber(Math.abs(d.users))}`);
  return parts.join(', ');
}

/** "1, 2 or 3" for three choices: the keys that pick a choice, written without a dash. */
function keyList(n: number): string {
  const keys = Array.from({ length: n }, (_, i) => String(i + 1));
  return keys.length > 1 ? `${keys.slice(0, -1).join(', ')} or ${keys[keys.length - 1]}` : keys.join('');
}

// ---------- layout pieces ----------
function buildDashboard(): HTMLElement {
  const cfg = C().config;
  meterEls = {} as Record<MeterKey, MeterEls>;
  const cards = METER_KEYS.map((k) => {
    const m = cfg.meters[k];
    const value = h('span', { class: 'meter-value', text: '0' });
    const delta = h('span', { class: 'delta', attrs: { 'aria-hidden': 'true' } });
    const fillEl = h('span', { class: 'meter-fill' });
    const bar = h(
      'span',
      {
        class: 'meter-bar',
        attrs: { role: 'meter', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': 0, 'aria-label': m.label },
      },
      fillEl,
    );
    const spark = buildSpark('meter');
    const card = h(
      'div',
      { class: `meter m-${k}`, attrs: { title: m.description ?? m.label } },
      h('div', { class: 'meter-top' }, icon(m.icon ?? 'sparkle'), h('span', { class: 'meter-label', text: m.label })),
      h('div', { class: 'meter-mid' }, value, delta, spark.box),
      bar,
      spark.text,
    );
    meterEls[k] = { card, value, fill: fillEl, bar, delta, spark };
    return card;
  });
  const uValue = h('span', { class: 'meter-value', text: '0' });
  const uDelta = h('span', { class: 'delta', attrs: { 'aria-hidden': 'true' } });
  const uSpark = buildSpark('users');
  usersEls = { value: uValue, delta: uDelta, spark: uSpark };
  const users = h(
    'div',
    { class: 'meter users-card' },
    h('div', { class: 'meter-top' }, icon('users'), h('span', { class: 'meter-label', text: cfg.usersLabel })),
    h('div', { class: 'meter-mid' }, uValue, uDelta, uSpark.box),
    uSpark.text,
  );
  shown = { meters: { money: 0, trust: 0, society: 0, morale: 0 }, users: 0 };
  return h('section', { class: 'dashboard', attrs: { 'aria-label': 'Dashboard' } }, cards, users);
}

function buildProgress(): HTMLElement {
  progress = h('ol', { class: 'progress', attrs: { 'aria-label': 'Quarters' } });
  return progress;
}

function updateProgress(): void {
  const total = C().config.totalQuarters;
  const q = S().quarter;
  progress.replaceChildren(
    ...Array.from({ length: total }, (_, i) => {
      const n = i + 1;
      const cls = n < q ? 'done' : n === q ? 'current' : '';
      return h('li', { class: cls, attrs: { 'aria-current': n === q ? 'step' : undefined } }, h('span', { text: `Q${n}` }));
    }),
  );
}

function buildFeed(): HTMLElement {
  feedList = h('ol', { class: 'feed-list', attrs: { 'aria-live': 'polite', 'aria-relevant': 'additions' } });
  feedCount = h('span', { class: 'count' });
  feedRendered = 0;
  return h(
    'aside',
    { class: 'feed', attrs: { 'aria-label': 'News feed' } },
    h('h2', { class: 'feed-title' }, icon('news'), h('span', { text: 'News Feed' }), feedCount),
    feedList,
  );
}

function updateFeed(): void {
  const feed = S().feed;
  if (feed.length === 0) {
    feedList.replaceChildren(h('li', { class: 'feed-empty', text: 'No headlines yet. Your choices will make the news.' }));
    feedRendered = 0;
  } else {
    if (feedRendered === 0) feedList.replaceChildren();
    for (let i = feedRendered; i < feed.length; i++) {
      const item = feed[i];
      feedList.prepend(
        h(
          'li',
          { class: `feed-item tone-${item.tone}${i >= feedRendered && feedRendered > 0 ? ' new' : ''}` },
          h('span', { class: 'feed-q', text: `Q${item.quarter}` }),
          h('p', { text: item.text }),
        ),
      );
    }
    feedRendered = feed.length;
  }
  feedCount.textContent = feed.length ? String(feed.length) : '';
}

// ---------- shared card bits ----------
function unitChip(unitId: string | undefined): HTMLElement | null {
  if (!unitId) return null;
  const unit = C().config.units.find((u) => u.id === unitId);
  if (!unit) return null;
  return h('span', { class: 'chip unit-chip', style: { '--u': safeColor(unit.color) }, text: unit.name });
}

function unitColor(unitId: string | undefined): string {
  return safeColor(C().config.units.find((u) => u.id === unitId)?.color);
}

function art(iconName: string | undefined, image: string | undefined, alt: string, color: string, seed: string): HTMLElement {
  if (image) {
    return h('div', { class: 'card-art' }, h('img', { attrs: { src: import.meta.env.BASE_URL + image.replace(/^\//, ''), alt } }));
  }
  const div = h('div', { class: 'card-art', attrs: { role: 'img', 'aria-label': alt } });
  div.innerHTML = cardArt(iconName, color, seed);
  return div;
}

function effectsHint(choice: Choice): HTMLElement | null {
  if (!ctx.showEffects) return null;
  const mc = choice.meterChanges ?? {};
  const txt = Object.entries(mc)
    .filter(([k]) => !k.startsWith('_'))
    .map(([k, v]) => `${k} ${Number(v) > 0 ? '+' : ''}${v}`)
    .join(' · ');
  const flags = (choice.setFlags ?? []).map((f) => `+${f}`).concat((choice.clearFlags ?? []).map((f) => `−${f}`));
  return h('small', { class: 'debug-effects', text: [txt, flags.join(' ')].filter(Boolean).join('  |  ') || 'no changes' });
}

function deltaChips(d: Deltas | undefined): HTMLElement {
  const cfg = C().config;
  const chips: HTMLElement[] = [];
  if (d) {
    for (const k of METER_KEYS) {
      const v = d.meters[k];
      if (!v) continue;
      chips.push(h('li', { class: `delta-chip m-${k} ${v > 0 ? 'up' : 'down'}` }, icon(cfg.meters[k].icon), h('span', { text: cfg.meters[k].label }), h('strong', { text: (v > 0 ? '+' : '−') + Math.abs(v) })));
    }
    if (d.users) chips.push(h('li', { class: `delta-chip users ${d.users > 0 ? 'up' : 'down'}` }, icon('users'), h('span', { text: cfg.usersLabel }), h('strong', { text: (d.users > 0 ? '+' : '−') + formatNumber(Math.abs(d.users)) })));
  }
  if (chips.length === 0) chips.push(h('li', { class: 'delta-chip none', text: 'No meter changes' }));
  return h('ul', { class: 'delta-chips', attrs: { 'aria-label': 'Meter changes' } }, chips);
}

export function conceptBox(entry: RecapEntry): HTMLElement | null {
  if (!entry.conceptNote) return null;
  return h(
    'div',
    { class: 'concept' },
    h('div', { class: 'concept-label' }, icon('lightbulb'), h('span', { text: 'AI concept' })),
    entry.conceptNote.term && h('strong', { class: 'concept-term', text: entry.conceptNote.term }),
    paras(paragraphs(entry.conceptNote.text)),
  );
}

// ---------- stage cards ----------
function quarterStartCard(): HTMLElement {
  const st = S();
  const cfg = C().config;
  const total = cfg.totalQuarters;
  const go = () => {
    nextCard(st, C());
    renderStage();
  };
  setKeyHandler((e) => {
    if (e.key === 'Enter' && (e.target as HTMLElement).tagName !== 'BUTTON') {
      e.preventDefault();
      go();
    }
  });
  const btn = button([h('span', { text: `Open Q${st.quarter} event` }), icon('arrowRight')], go, 'btn primary big');
  if (st.quarter === 1 && st.recap.length === 0) {
    return h(
      'article',
      { class: 'card intro-card' },
      art('rocket', undefined, 'A rocket launching from a glowing launch pad', '#2cf6c3', 'intro'),
      h(
        'div',
        { class: 'card-body' },
        h('div', { class: 'card-meta' }, h('span', { class: 'chip', text: `Quarter 1 of ${total}` })),
        h('h2', { text: t(cfg.intro.title) }),
        paras(paragraphs(t(cfg.intro.text))),
        h('div', { class: 'actions' }, btn),
      ),
    );
  }
  const r = st.report;
  const diff = r ? r.usersAfter - r.usersBefore : 0;
  const pct = r && r.usersBefore > 0 ? Math.round((diff / r.usersBefore) * 100) : 0;
  return h(
    'article',
    { class: 'card quarter-card' },
    h(
      'div',
      { class: 'card-body' },
      h('div', { class: 'card-meta' }, h('span', { class: 'chip', text: `Quarter ${st.quarter} of ${total}` })),
      h('h2', { text: `Quarter ${st.quarter}` }),
      h('h3', { class: 'small-head', text: 'Quarterly report' }),
      r &&
        h(
          'p',
          { class: 'report-line' },
          icon('users'),
          h('span', { text: `${cfg.usersLabel}: ${formatNumber(r.usersBefore)} → ` }),
          h('strong', { text: formatNumber(r.usersAfter) }),
          h('span', { class: diff >= 0 ? 'up' : 'down', text: ` (${diff >= 0 ? '+' : '−'}${Math.abs(pct)}%)` }),
        ),
      (cfg.userGrowth?.percentPerTrustPoint ?? 0) > 0 &&
        h('p', { class: 'muted small', text: `Higher ${cfg.meters.trust.label} grows your ${cfg.usersLabel.toLowerCase()} faster each quarter.` }),
      h('div', { class: 'actions' }, btn),
    ),
  );
}

function decisionCard(): HTMLElement {
  const st = S();
  const card = st.card!;
  if (card.kind === 'quiet') return quietCard();
  let title: string, situation: string, unit: string | undefined, iconName: string | undefined, image: string | undefined, alt: string;
  let choices: Choice[];
  let ribbon: HTMLElement | null = null;
  if (card.kind === 'event') {
    const ev = getEvent(C(), card.id)!;
    const v = applyVariant(ev, st);
    ({ title, situation, unit, icon: iconName, image } = v);
    alt = v.imageAlt ?? v.title;
    choices = ev.choices;
  } else {
    const cb = getCallback(C(), card.id)!;
    const v = applyVariant(cb, st);
    ({ title, situation, unit, icon: iconName, image } = v);
    alt = v.imageAlt ?? v.title;
    choices = callbackChoices(cb);
    ribbon = h('div', { class: 'ribbon' }, icon('rewind'), h('span', { text: `Delayed consequence · from a choice in Q${Math.max(1, st.quarter - (cb.delay || 1))}` }));
  }
  const visible = visibleChoiceIndices(choices, st);
  let selected = -1;
  const lockBtn = button([h('span', { text: visible.length === 1 ? 'Continue' : 'Lock in decision' }), icon('check')], () => confirm(), 'btn primary big', { disabled: true });
  const choiceButtons = visible.map((idx, n) =>
    h(
      'button',
      {
        class: 'choice',
        attrs: { type: 'button', 'aria-pressed': 'false', 'data-index': idx },
        on: { click: () => select(n), dblclick: () => confirm() },
      },
      h('span', { class: 'choice-key', attrs: { 'aria-hidden': 'true' }, text: String(n + 1) }),
      h('span', { class: 'choice-label' }, t(choices[idx].label), effectsHint(choices[idx])),
    ),
  );
  function select(n: number) {
    selected = visible[n];
    choiceButtons.forEach((b, i) => {
      b.setAttribute('aria-pressed', String(i === n));
      b.classList.toggle('selected', i === n);
    });
    lockBtn.disabled = false;
  }
  function confirm() {
    if (selected < 0) return;
    choose(st, C(), selected);
    renderStage();
  }
  if (visible.length === 1) select(0);
  setKeyHandler((e) => {
    const n = Number(e.key);
    if (Number.isInteger(n) && n >= 1 && n <= visible.length) {
      select(n - 1);
      choiceButtons[n - 1].focus();
    } else if (e.key === 'Enter') {
      const target = e.target as HTMLElement;
      // Enter on a choice picks it and locks it in; Space only picks it.
      const n2 = choiceButtons.indexOf(target as HTMLButtonElement);
      if (n2 >= 0) {
        e.preventDefault();
        select(n2);
        confirm();
      } else if (selected >= 0 && target.tagName !== 'BUTTON') {
        e.preventDefault();
        confirm();
      }
    }
  });
  const color = unitColor(unit);
  return h(
    'article',
    { class: `card decision-card${card.kind === 'callback' ? ' is-callback' : ''}`, style: { '--u': color } },
    art(iconName, image, alt, color, ('id' in card ? card.id : 'x') + st.quarter),
    h(
      'div',
      { class: 'card-body' },
      ribbon,
      h('div', { class: 'card-meta' }, h('span', { class: 'chip', text: `Q${st.quarter} · ${card.kind === 'callback' ? 'Callback' : 'Event'}` }), unitChip(unit)),
      h('h2', { text: t(title) }),
      paras(paragraphs(t(situation)), 'situation'),
      h('h3', { class: 'choices-head', attrs: { id: 'choices-head' }, text: visible.length === 1 ? 'What happens next' : 'What do you do?' }),
      h('div', { class: 'choices', attrs: { role: 'group', 'aria-labelledby': 'choices-head' } }, choiceButtons),
      h('p', { class: 'hint muted small', text: visible.length > 1 ? `Keyboard: press ${keyList(visible.length)} to pick, Enter to lock in.` : '' }),
      h('div', { class: 'actions' }, lockBtn),
    ),
  );
}

function quietCard(): HTMLElement {
  const st = S();
  const q = C().config.quietQuarter;
  const go = () => {
    acknowledgeQuiet(st, C());
    renderStage();
  };
  setKeyHandler((e) => {
    if (e.key === 'Enter' && (e.target as HTMLElement).tagName !== 'BUTTON') {
      e.preventDefault();
      go();
    }
  });
  return h(
    'article',
    { class: 'card decision-card quiet' },
    art(q.icon ?? 'clock', undefined, q.imageAlt ?? t(q.title), '#7ca8ff', 'quiet' + st.quarter),
    h(
      'div',
      { class: 'card-body' },
      h('div', { class: 'card-meta' }, h('span', { class: 'chip', text: `Q${st.quarter}` })),
      h('h2', { text: t(q.title) }),
      paras(paragraphs(t(q.situation)), 'situation'),
      h('div', { class: 'actions' }, button([h('span', { text: 'Continue' }), icon('arrowRight')], go, 'btn primary big')),
    ),
  );
}

function consequenceCard(): HTMLElement {
  const st = S();
  const r = st.lastResult!;
  const total = C().config.totalQuarters;
  const finalStep = !!st.ending || (st.quarter >= total && st.mainDone && st.queue.length === 0);
  const label = st.ending ? 'See what happened' : finalStep ? 'See your cover story' : 'Next';
  const go = () => {
    continueGame(st, C());
    if (st.phase === 'ended') {
      saveGame();
      navigate('ending');
    } else renderStage();
  };
  setKeyHandler((e) => {
    if (e.key === 'Enter' && (e.target as HTMLElement).tagName !== 'BUTTON') {
      e.preventDefault();
      go();
    }
  });
  return h(
    'article',
    { class: 'card consequence-card', style: { '--u': unitColor(r.unit) } },
    h(
      'div',
      { class: 'card-body' },
      h('div', { class: 'card-meta' }, h('span', { class: 'chip', text: `Q${r.quarter} · Result` }), unitChip(r.unit)),
      h('h2', { text: r.title }),
      h('p', { class: 'you-chose' }, h('span', { class: 'muted', text: 'You chose: ' }), h('strong', { text: r.choiceLabel ?? '' })),
      paras(paragraphs(r.consequence ?? ''), 'consequence'),
      deltaChips(r.deltas),
      r.headline &&
        h(
          'figure',
          { class: 'news-flash' },
          h('span', { class: 'nf-tag', text: 'Breaking' }),
          h('blockquote', { class: 'nf-head', text: r.headline }),
          h('figcaption', { class: 'nf-src', text: 'Added to your news feed' }),
        ),
      C().config.showConceptAfterEachChoice && conceptBox(r),
      st.ending && h('p', { class: 'game-over-note', text: 'One of your meters hit its limit. The game is over.' }),
      h('div', { class: 'actions' }, button([h('span', { text: label }), icon('arrowRight')], go, 'btn primary big')),
    ),
  );
}

export function renderStage(): void {
  const st = S();
  if (st.phase === 'ended') {
    saveGame();
    navigate('ending');
    return;
  }
  let cardEl: HTMLElement;
  let deltas: Deltas | undefined;
  if (st.phase === 'quarterStart') {
    cardEl = quarterStartCard();
    if (st.report && st.report.usersAfter !== st.report.usersBefore && shown.users !== st.users)
      deltas = { meters: {}, users: st.report.usersAfter - st.report.usersBefore };
  } else if (st.phase === 'consequence') {
    cardEl = consequenceCard();
    deltas = st.lastResult?.deltas;
  } else if (st.card?.kind === 'quiet') cardEl = quietCard();
  else cardEl = decisionCard();
  cardEl.classList.add('enter');
  stage.replaceChildren(cardEl);
  updateDashboard(deltas);
  if (deltas && st.phase === 'consequence') {
    const txt = describeDeltas(deltas);
    if (txt) announce(txt);
  }
  updateFeed();
  updateProgress();
  saveGame();
  focusHeading(stage);
  const top = stage.getBoundingClientRect().top;
  if (top < 0 || top > window.innerHeight * 0.6) stage.scrollIntoView({ behavior: settings.reducedMotion ? 'auto' : 'smooth', block: 'start' });
}

export function rerenderGame(): void {
  navigate('game');
}

function renderGame(root: HTMLElement): void {
  if (!ctx.state) {
    navigate('title');
    return;
  }
  const st = S();
  if (st.phase === 'ended') {
    navigate('ending');
    return;
  }
  const cfg = C().config;
  const restart = () =>
    confirmDialog('Restart the game?', 'Your current progress will be lost.', 'Restart', () => {
      ctx.state = newGame(C(), st.founderName, st.startupName);
      saveGame();
      navigate('game');
    });
  stage = h('main', { class: 'stage', attrs: { id: 'stage' } });
  root.append(
    h(
      'div',
      { class: 'game screen' },
      h(
        'header',
        { class: 'topbar' },
        h(
          'button',
          { class: 'logo small-logo', attrs: { type: 'button', 'aria-label': 'Back to main menu' }, on: { click: () => navigate('title') } },
          h('span', { class: 'logo-mark' }, icon('chart')),
          h('span', { class: 'logo-text', text: cfg.gameTitle }),
        ),
        h('span', { class: 'chip app-name', text: startupName(C(), st) }),
        buildProgress(),
        h(
          'div',
          { class: 'top-buttons' },
          button([icon('restart'), h('span', { class: 'label', text: 'Restart' })], restart, 'btn ghost icon-btn', { 'aria-label': 'Restart game' }),
          button([icon('settings'), h('span', { class: 'label', text: 'Settings' })], openSettings, 'btn ghost icon-btn', { 'aria-label': 'Settings' }),
        ),
      ),
      buildDashboard(),
      h('div', { class: 'game-grid' }, stage, buildFeed()),
    ),
  );
  // Start meters from their saved values without a count-up on load.
  shown = { meters: { ...st.meters }, users: st.users };
  renderStage();
}

registerScreen('game', renderGame);

export type { GameState };
