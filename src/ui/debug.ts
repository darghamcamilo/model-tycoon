// Author tools. Open the game with ?debug=1 in the address bar.
import { ctx, navigate, saveGame } from './app.ts';
import { button, h } from './dom.ts';
import { beginQuarter, newGame, pickFinalEnding } from '../engine.ts';
import { METER_KEYS } from '../types.ts';

function allFlags(): string[] {
  const set = new Set<string>();
  const add = (list?: string[]) => list?.forEach((f) => set.add(f));
  for (const e of ctx.content.events) for (const c of e.choices ?? []) add(c.setFlags);
  for (const cb of ctx.content.callbacks) {
    add(cb.setFlags);
    for (const c of cb.choices ?? []) add(c.setFlags);
  }
  if (ctx.state) Object.keys(ctx.state.flags).forEach((f) => set.add(f));
  return [...set].sort();
}

function ensureState() {
  if (!ctx.state) ctx.state = newGame(ctx.content, '');
  return ctx.state;
}

let panel: HTMLElement;
let toggleBtn: HTMLButtonElement;

/** Apply a debug change, then close the panel so the result is visible. */
function refresh(): void {
  saveGame();
  navigate(ctx.state?.phase === 'ended' ? 'ending' : 'game');
  panel.hidden = true;
  toggleBtn.setAttribute('aria-expanded', 'false');
}

function render(): void {
  const st = ctx.state;
  const total = ctx.content.config.totalQuarters;
  const errors = ctx.issues.filter((i) => i.level === 'error');
  const warnings = ctx.issues.filter((i) => i.level === 'warning');

  const meterInputs = METER_KEYS.map((k) =>
    h('label', { class: 'dbg-meter' }, h('span', { text: k }), h('input', { attrs: { type: 'number', min: 0, max: 100, value: st?.meters[k] ?? ctx.content.config.startingMeters[k], 'data-meter': k } })),
  );
  const usersInput = h('input', { attrs: { type: 'number', min: 0, value: st?.users ?? ctx.content.config.startingUsers } });
  const flagBoxes = allFlags().map((f) =>
    h('label', { class: 'dbg-flag' }, h('input', { attrs: { type: 'checkbox', checked: !!st && f in st.flags, 'data-flag': f } }), h('span', { text: f })),
  );
  const quarterSel = h('select', null, Array.from({ length: total }, (_, i) => h('option', { attrs: { value: i + 1, selected: st?.quarter === i + 1 }, text: `Q${i + 1}` })));

  const apply = () => {
    const s = ensureState();
    for (const inp of panel.querySelectorAll<HTMLInputElement>('input[data-meter]')) {
      s.meters[inp.dataset.meter as (typeof METER_KEYS)[number]] = Math.max(0, Math.min(100, Number(inp.value) || 0));
    }
    s.users = Math.max(0, Number(usersInput.value) || 0);
    for (const inp of panel.querySelectorAll<HTMLInputElement>('input[data-flag]')) {
      const f = inp.dataset.flag!;
      if (inp.checked && !(f in s.flags)) {
        s.flags[f] = s.quarter;
        s.flagOrder.push(f);
      } else if (!inp.checked && f in s.flags) {
        delete s.flags[f];
        s.flagOrder = s.flagOrder.filter((x) => x !== f);
      }
    }
  };

  panel.replaceChildren(
    h('h2', { text: 'Debug / author tools' }),
    h('p', { class: 'small', text: 'Only visible with ?debug=1. Changes here are for testing content.' }),
    h('details', { attrs: { open: errors.length > 0 } },
      h('summary', { text: `Content check: ${errors.length} error(s), ${warnings.length} warning(s)` }),
      h('ul', { class: 'dbg-issues' }, ctx.issues.map((i) => h('li', { class: i.level }, h('strong', { text: i.where }), h('span', { text: i.message })))),
    ),
    h('label', { class: 'dbg-flag' },
      h('input', { attrs: { type: 'checkbox', checked: ctx.showEffects }, on: { change: (e) => { ctx.showEffects = (e.target as HTMLInputElement).checked; if (ctx.screen === 'game') navigate('game'); } } }),
      h('span', { text: 'Show meter effects on choices (spoilers)' }),
    ),
    h('fieldset', null, h('legend', { text: 'Meters & users' }), h('div', { class: 'dbg-grid' }, meterInputs, h('label', { class: 'dbg-meter' }, h('span', { text: 'users' }), usersInput))),
    h('fieldset', null, h('legend', { text: 'Flags' }), flagBoxes.length ? flagBoxes : h('p', { class: 'small', text: 'No flags in content yet.' })),
    h('div', { class: 'dbg-row' },
      button('Apply meters & flags', () => { apply(); refresh(); }, 'btn small'),
    ),
    h('fieldset', null, h('legend', { text: 'Jump' }),
      h('div', { class: 'dbg-row' },
        quarterSel,
        button('Start this quarter (with current meters & flags)', () => {
          apply();
          const s = ensureState();
          s.quarter = Number(quarterSel.value);
          s.ending = null;
          beginQuarter(s, ctx.content, false);
          refresh();
        }, 'btn small'),
      ),
      h('div', { class: 'dbg-row' },
        ctx.content.callbacks.map((cb) =>
          button(`Fire callback: ${cb.id}`, () => {
            apply();
            const s = ensureState();
            s.ending = null;
            beginQuarter(s, ctx.content, false);
            s.fired = s.fired.filter((x) => x !== cb.id);
            delete s.scheduled[cb.id];
            s.queue.unshift(cb.id);
            refresh();
          }, 'btn small'),
        ),
      ),
      h('div', { class: 'dbg-row' },
        button('Go to final ending now', () => {
          apply();
          const s = ensureState();
          s.ending = { id: pickFinalEnding(s, ctx.content)?.id ?? '' };
          s.phase = 'ended';
          refresh();
        }, 'btn small'),
      ),
    ),
    ...(st ? [h('pre', { class: 'dbg-state', text: `quarter: ${st.quarter}  phase: ${st.phase}\nflags: ${JSON.stringify(st.flags)}\nscheduled callbacks: ${JSON.stringify(st.scheduled)}\nfired: ${JSON.stringify(st.fired)}  cancelled: ${JSON.stringify(st.cancelled)}` })] : []),
  );
}

export function mountDebug(): void {
  panel = h('div', { class: 'dbg-panel', attrs: { hidden: true, id: 'dbg-panel' } });
  const toggle = h('button', { class: 'dbg-toggle', attrs: { type: 'button', 'aria-expanded': 'false', 'aria-controls': 'dbg-panel' }, text: 'Debug' });
  toggleBtn = toggle;
  toggle.addEventListener('click', () => {
    const open = panel.hidden;
    panel.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    if (open) render();
  });
  document.body.append(toggle, panel);
}

/** Small banner shown to everyone when content has errors. */
export function mountErrorBanner(): void {
  const errors = ctx.issues.filter((i) => i.level === 'error');
  if (errors.length === 0) return;
  for (const i of errors) console.warn(`[content error] ${i.where}: ${i.message}`);
  document.body.append(
    h('div', { class: 'content-banner', attrs: { role: 'status' } },
      `Content has ${errors.length} error(s). `,
      ctx.debug ? 'Open the Debug panel to see them.' : 'Add ?debug=1 to the address to see them, or run "npm run validate".'),
  );
}
