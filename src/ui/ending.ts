import { ctx, navigate, registerScreen, saveGame } from './app.ts';
import { button, focusHeading, h, icon, paras, safeColor } from './dom.ts';
import { founderArt } from './art.ts';
import { conceptBox } from './game.ts';
import { getEnding, newGame, resolveEnding } from '../engine.ts';
import { fill, formatNumber, paragraphs, startupName } from '../text.ts';
import { openSettings } from './screens.ts';
import { METER_KEYS } from '../types.ts';
import type { Deltas, RecapEntry } from '../types.ts';

const TONE_COLOR = { good: '#2cf6c3', mixed: '#ffc65c', bad: '#ff5c7a' } as const;

function header(): HTMLElement {
  return h(
    'header',
    { class: 'page-head' },
    h('button', { class: 'logo small-logo', attrs: { type: 'button', 'aria-label': 'Back to main menu' }, on: { click: () => navigate('title') } }, h('span', { class: 'logo-mark' }, icon('chart')), h('span', { class: 'logo-text', text: ctx.content.config.gameTitle })),
    h('div', { class: 'top-buttons' }, button([icon('settings'), h('span', { class: 'label', text: 'Settings' })], openSettings, 'btn ghost icon-btn', { 'aria-label': 'Settings' })),
  );
}

function playAgain(): void {
  ctx.state = newGame(ctx.content, ctx.state?.founderName ?? '', ctx.state?.startupName ?? '');
  saveGame();
  navigate('game');
}

function renderEnding(root: HTMLElement): void {
  const st = ctx.state;
  if (!st || st.phase !== 'ended') {
    navigate('title');
    return;
  }
  const content = ctx.content;
  const cfg = content.config;
  const base = getEnding(st, content);
  const tf = (s: string) => fill(s, { content, state: st, triggerMeter: st.ending?.triggerMeter, triggerValue: st.ending?.triggerValue });

  if (!base) {
    root.append(h('main', { class: 'screen page' }, header(), h('article', { class: 'panel narrow' }, h('h1', { text: 'No ending found' }), h('p', { text: 'Add an ending to endings.json (see CONTENT_GUIDE.md).' }), button('Decision Recap', () => navigate('recap'), 'btn primary'))));
    focusHeading(root);
    return;
  }
  const e = resolveEnding(base, st);
  const tone = e.tone ?? 'mixed';
  const color = TONE_COLOR[tone] ?? TONE_COLOR.mixed;
  const early = !!st.ending?.triggerMeter;
  const status = early
    ? `Game over in Q${Math.min(st.quarter, cfg.totalQuarters)}: ${cfg.meters[st.ending!.triggerMeter!].label} hit ${st.ending!.triggerValue}`
    : `You finished all ${cfg.totalQuarters} quarters`;

  const artDiv = h('div', { class: 'cover-art' });
  artDiv.innerHTML = founderArt(color);

  const cover = h(
    'section',
    { class: `cover tone-${tone}`, style: { '--tone': safeColor(color) }, attrs: { 'aria-label': 'Magazine cover' } },
    h('div', { class: 'cover-masthead', text: tf(e.magazine ?? content.endings.magazine) }),
    h('div', { class: 'cover-issue' }, h('span', { text: e.issue ? tf(e.issue) : '' }), h('span', { text: startupName(content, st) })),
    artDiv,
    h('div', { class: 'cover-text' },
      h('h1', { class: 'cover-headline', text: tf(e.coverHeadline) }),
      e.coverSubhead && h('p', { class: 'cover-subhead', text: tf(e.coverSubhead) }),
    ),
    e.coverLines && e.coverLines.length > 0 && h('ul', { class: 'cover-lines' }, e.coverLines.map((l) => h('li', { text: tf(l) }))),
    h('div', { class: 'barcode', attrs: { 'aria-hidden': 'true' } }),
  );

  const stats = h(
    'dl',
    { class: 'final-stats' },
    METER_KEYS.map((k) => h('div', { class: `stat m-${k}` }, h('dt', null, icon(cfg.meters[k].icon), cfg.meters[k].label), h('dd', { text: String(st.meters[k]) }))),
    h('div', { class: 'stat users' }, h('dt', null, icon('users'), cfg.usersLabel), h('dd', { text: formatNumber(st.users) })),
  );

  const story = h(
    'article',
    { class: 'story panel' },
    h('p', { class: `status-pill ${early ? 'bad' : 'good'}`, text: status }),
    h('h2', { text: tf(e.storyTitle ?? e.coverHeadline) }),
    paras(e.body.flatMap((b) => paragraphs(tf(b)))),
    e.pullQuote && h('blockquote', { class: 'pull-quote', text: tf(e.pullQuote) }),
    h('h3', { class: 'small-head', text: 'Final dashboard' }),
    stats,
    h(
      'div',
      { class: 'actions' },
      button([h('span', { text: 'Decision Recap' }), icon('arrowRight')], () => navigate('recap'), 'btn primary big'),
      button([icon('restart'), h('span', { text: 'Play again' })], playAgain, 'btn'),
    ),
  );

  root.append(h('main', { class: 'screen page ending-screen enter' }, header(), h('div', { class: 'ending-grid' }, cover, story)));
  focusHeading(root.querySelector('.cover') ?? root);
}

function deltaText(d: Deltas | undefined): HTMLElement | null {
  if (!d) return null;
  const cfg = ctx.content.config;
  const items: HTMLElement[] = [];
  for (const k of METER_KEYS) {
    const v = d.meters[k];
    if (v) items.push(h('li', { class: `delta-chip small m-${k} ${v > 0 ? 'up' : 'down'}` }, h('span', { text: cfg.meters[k].label }), h('strong', { text: (v > 0 ? '+' : '−') + Math.abs(v) })));
  }
  if (d.users) items.push(h('li', { class: `delta-chip small users ${d.users > 0 ? 'up' : 'down'}` }, h('span', { text: cfg.usersLabel }), h('strong', { text: (d.users > 0 ? '+' : '−') + formatNumber(Math.abs(d.users)) })));
  if (!items.length) return null;
  return h('ul', { class: 'delta-chips' }, items);
}

function recapItem(r: RecapEntry): HTMLElement {
  const cfg = ctx.content.config;
  const unit = cfg.units.find((u) => u.id === r.unit);
  const kind = r.kind === 'callback' ? 'Callback' : r.kind === 'quiet' ? 'Quiet quarter' : 'Event';
  return h(
    'li',
    { class: `recap-item kind-${r.kind}`, style: { '--u': safeColor(unit?.color) } },
    h('div', { class: 'recap-q' }, h('span', { text: `Q${r.quarter}` })),
    h(
      'div',
      { class: 'recap-body' },
      h('div', { class: 'card-meta' }, h('span', { class: 'chip', text: kind }), unit && h('span', { class: 'chip unit-chip', text: unit.name })),
      h('h3', { text: r.title }),
      r.choiceLabel && h('p', { class: 'you-chose' }, h('span', { class: 'muted', text: 'You chose: ' }), h('strong', { text: r.choiceLabel })),
      r.consequence && paras(paragraphs(r.consequence), 'muted'),
      deltaText(r.deltas),
      r.headline && h('p', { class: 'recap-headline' }, icon('news'), h('span', { text: r.headline })),
      conceptBox(r),
    ),
  );
}

function renderRecap(root: HTMLElement): void {
  const st = ctx.state;
  if (!st) {
    navigate('title');
    return;
  }
  const cfg = ctx.content.config;
  const met = new Set(st.recap.map((r) => r.unit).filter(Boolean));
  const units = h(
    'section',
    { class: 'panel units-panel' },
    h('h2', { text: 'Course units you encountered' }),
    h('p', { class: 'muted', text: `${cfg.units.filter((u) => met.has(u.id)).length} of ${cfg.units.length} units` }),
    h(
      'ul',
      { class: 'unit-grid' },
      cfg.units.map((u) =>
        h(
          'li',
          { class: `unit-tile${met.has(u.id) ? ' met' : ''}`, style: { '--u': safeColor(u.color) } },
          icon(met.has(u.id) ? 'check' : 'lock'),
          h('span', { text: u.name }),
          h('span', { class: 'sr-only', text: met.has(u.id) ? ' (encountered)' : ' (not encountered this time)' }),
        ),
      ),
    ),
  );
  root.append(
    h(
      'main',
      { class: 'screen page recap-screen enter' },
      header(),
      h(
        'div',
        { class: 'recap-wrap' },
        h('h1', { text: 'Decision Recap' }),
        h('p', { class: 'lead muted', text: 'Every quarter, what you chose, what happened, and the AI idea behind it.' }),
        units,
        h('ol', { class: 'recap-list' }, st.recap.map(recapItem)),
        h(
          'div',
          { class: 'actions wrap no-print' },
          button([icon('restart'), h('span', { text: 'Play again' })], playAgain, 'btn primary big'),
          button('Back to cover story', () => navigate('ending'), 'btn', { disabled: st.phase !== 'ended' }),
          button('Print / save as PDF', () => window.print(), 'btn'),
          button('Credits & AI Disclosure', () => navigate('credits'), 'btn ghost'),
          button('Main menu', () => navigate('title'), 'btn ghost'),
        ),
      ),
    ),
  );
  focusHeading(root);
}

registerScreen('ending', renderEnding);
registerScreen('recap', renderRecap);
