import { ctx, clearSavedGame, hasSavedGame, loadSavedGame, navigate, registerScreen, saveGame, setKeyHandler } from './app.ts';
import { button, focusHeading, h, icon, paras } from './dom.ts';
import { fill, paragraphs, startupName } from '../text.ts';
import { cleanName, MAX_FOUNDER_NAME, MAX_STARTUP_NAME, newGame } from '../engine.ts';
import { settings, updateSettings, type TextSize } from '../settings.ts';
import { METER_KEYS } from '../types.ts';
import type { GameState } from '../types.ts';

/** A throwaway state so {appName}-style placeholders work outside a game. */
export function previewState(): GameState {
  return ctx.state ?? newGame(ctx.content, '');
}

function logo(): HTMLElement {
  return h(
    'div',
    { class: 'logo' },
    h('span', { class: 'logo-mark' }, icon('chart')),
    h('span', { class: 'logo-text', text: ctx.content.config.gameTitle }),
  );
}

// ---------- Dialogs ----------

export function openDialog(build: (close: () => void) => HTMLElement[], label: string): void {
  const dialog = h('dialog', { class: 'dialog', attrs: { 'aria-label': label } });
  const opener = document.activeElement as HTMLElement | null;
  const close = () => {
    dialog.close();
  };
  dialog.addEventListener('close', () => {
    dialog.remove();
    opener?.focus?.();
  });
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) close();
  });
  dialog.append(...build(close));
  document.body.appendChild(dialog);
  dialog.showModal();
  focusHeading(dialog);
}

export function confirmDialog(title: string, message: string, confirmLabel: string, onConfirm: () => void): void {
  openDialog(
    (close) => [
      h('h2', { text: title }),
      h('p', { text: message }),
      h(
        'div',
        { class: 'actions' },
        button('Cancel', close, 'btn ghost'),
        button(
          confirmLabel,
          () => {
            close();
            onConfirm();
          },
          'btn danger',
        ),
      ),
    ],
    title,
  );
}

export function openSettings(): void {
  openDialog((close) => {
    const sizes: [TextSize, string][] = [
      ['normal', 'Normal'],
      ['large', 'Large'],
      ['xlarge', 'Extra large'],
    ];
    const sizeGroup = h(
      'div',
      { class: 'segmented', attrs: { role: 'radiogroup', 'aria-label': 'Text size' } },
      sizes.map(([value, label]) =>
        h(
          'label',
          { class: 'seg' },
          h('input', {
            attrs: { type: 'radio', name: 'textsize', value, checked: settings.textSize === value },
            on: { change: () => updateSettings({ textSize: value }) },
          }),
          h('span', { text: label }),
        ),
      ),
    );
    const toggle = (label: string, desc: string, checked: boolean, onChange: (v: boolean) => void) =>
      h(
        'label',
        { class: 'switch-row' },
        h('span', null, h('strong', { text: label }), h('small', { text: desc })),
        h('input', {
          class: 'switch',
          attrs: { type: 'checkbox', role: 'switch', checked },
          on: { change: (e) => onChange((e.target as HTMLInputElement).checked) },
        }),
      );
    return [
      h('h2', { text: 'Settings' }),
      h('fieldset', { class: 'field' }, h('legend', { text: 'Text size' }), sizeGroup),
      toggle('Reduced motion', 'Turns off animations and sliding.', settings.reducedMotion, (v) => updateSettings({ reducedMotion: v })),
      toggle('Extra high contrast', 'Pure black background and brighter text.', settings.highContrast, (v) => updateSettings({ highContrast: v })),
      h(
        'div',
        { class: 'field danger-zone' },
        h('p', { class: 'muted', text: 'Saved progress is stored only in this browser.' }),
        button(
          'Delete saved game on this device',
          () => {
            close();
            confirmDialog('Delete saved game?', 'Your progress on this device will be erased.', 'Delete', () => {
              clearSavedGame();
              ctx.state = null;
              navigate('title');
            });
          },
          'btn ghost small',
        ),
      ),
      h('div', { class: 'actions' }, button('Done', close, 'btn primary')),
    ];
  }, 'Settings');
}

export function topButtons(): HTMLElement {
  return h(
    'div',
    { class: 'top-buttons' },
    button([icon('settings'), h('span', { class: 'label', text: 'Settings' })], openSettings, 'btn ghost icon-btn', { 'aria-label': 'Settings' }),
  );
}

// ---------- Title ----------

function renderTitle(root: HTMLElement): void {
  const cfg = ctx.content.config;
  const saved = hasSavedGame() ? loadSavedGame() : null;
  const startNew = () => {
    if (saved) confirmDialog('Start a new game?', 'Your saved game will be replaced.', 'Start new game', () => navigate('setup'));
    else navigate('setup');
  };
  const menu = h(
    'nav',
    { class: 'menu', attrs: { 'aria-label': 'Main menu' } },
    saved &&
      button(
        [icon('rewind'), h('span', null, 'Continue ', h('small', { text: `Q${Math.min(saved.quarter, cfg.totalQuarters)} of ${cfg.totalQuarters}` }))],
        () => {
          ctx.state = saved;
          navigate('game');
        },
        'btn primary big',
      ),
    button([icon('rocket'), h('span', { text: 'New game' })], startNew, saved ? 'btn big' : 'btn primary big'),
    button([icon('book'), h('span', { text: 'How to play' })], () => navigate('howto'), 'btn big'),
    button([icon('settings'), h('span', { text: 'Settings' })], openSettings, 'btn big'),
    button([icon('lightbulb'), h('span', { text: 'Credits & AI Disclosure' })], () => navigate('credits'), 'btn big'),
  );
  root.append(
    h(
      'main',
      { class: 'screen title-screen enter' },
      h('div', { class: 'title-orbs', attrs: { 'aria-hidden': 'true' } }, h('span'), h('span'), h('span')),
      h(
        'div',
        { class: 'title-inner' },
        h('h1', { class: 'title-logo' }, logo()),
        cfg.tagline && h('p', { class: 'tagline', text: cfg.tagline }),
        h('p', { class: 'app-chip' }, 'Your startup: ', h('strong', { text: startupName(ctx.content, saved ?? ctx.state) })),
        menu,
        h('p', { class: 'privacy-note' }, icon('lock'), ' No accounts. No tracking. Progress saves on this device only.'),
      ),
    ),
  );
  focusHeading(root);
}

// ---------- How to play ----------

function renderHowTo(root: HTMLElement): void {
  const cfg = ctx.content.config;
  const st = previewState();
  root.append(
    h(
      'main',
      { class: 'screen page enter' },
      h('header', { class: 'page-head' }, logo(), topButtons()),
      h(
        'article',
        { class: 'panel narrow' },
        h('h1', { text: 'How to Play' }),
        h(
          'ol',
          { class: 'howto-steps' },
          cfg.howToPlay.map((p, i) => h('li', null, h('span', { class: 'step-num', text: String(i + 1) }), h('p', { text: fill(p, { content: ctx.content, state: st }) }))),
        ),
        h(
          'ul',
          { class: 'legend', attrs: { 'aria-label': 'The four meters' } },
          METER_KEYS.map((k) =>
            h('li', { class: `legend-item m-${k}` }, icon(cfg.meters[k].icon), h('span', { text: cfg.meters[k].label })),
          ),
        ),
        h(
          'div',
          { class: 'actions' },
          button('Back', () => navigate('title'), 'btn ghost'),
          button([h('span', { text: 'Start playing' }), icon('arrowRight')], () => navigate('setup'), 'btn primary'),
        ),
      ),
    ),
  );
  focusHeading(root);
}

// ---------- Credits ----------

function renderCredits(root: HTMLElement): void {
  const cr = ctx.content.credits;
  const back = ctx.state?.phase === 'ended' ? 'recap' : 'title';
  root.append(
    h(
      'main',
      { class: 'screen page enter' },
      h('header', { class: 'page-head' }, logo(), topButtons()),
      h(
        'article',
        { class: 'panel narrow credits' },
        h('h1', { text: cr.title }),
        cr.sections.map((s) => h('section', null, h('h2', { text: s.heading }), paras(s.body.flatMap((b) => paragraphs(b))))),
        h('div', { class: 'actions' }, button('Back', () => navigate(back), 'btn primary')),
      ),
    ),
  );
  focusHeading(root);
}

// ---------- Setup (startup name + founder name) ----------

function renderSetup(root: HTMLElement): void {
  const cfg = ctx.content.config;
  const field = (id: string, maxlength: number, hintId: string) =>
    h('input', {
      class: 'text-input',
      attrs: { id, type: 'text', maxlength, autocomplete: 'off', spellcheck: 'false', 'aria-describedby': hintId },
    });
  const startupInput = field('startup-name', MAX_STARTUP_NAME, 'startup-hint');
  const founderInput = field('founder-name', MAX_FOUNDER_NAME, 'founder-hint');
  startupInput.placeholder = cfg.appName;
  const founderHint = h('p', { class: 'muted small field-hint', attrs: { id: 'founder-hint' } });
  const launchText = h('span');
  // The founder's default name and the Launch button follow the startup name as it is typed.
  const refresh = () => {
    const name = cleanName(startupInput.value, MAX_STARTUP_NAME) || cfg.appName;
    const defaultFounder = cfg.defaultFounderName.replace(/\{appName\}/g, () => name); // a function, so a $ in the name stays a $
    founderInput.placeholder = defaultFounder;
    founderHint.textContent = `Leave it blank to play as "${defaultFounder}". A nickname is fine.`;
    launchText.textContent = `Launch ${name}`;
  };
  startupInput.addEventListener('input', refresh);
  refresh();
  const start = () => {
    ctx.state = newGame(ctx.content, founderInput.value, startupInput.value);
    saveGame();
    navigate('game');
  };
  for (const input of [startupInput, founderInput]) {
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') start();
    });
  }
  root.append(
    h(
      'main',
      { class: 'screen page enter' },
      h('header', { class: 'page-head' }, logo(), topButtons()),
      h(
        'article',
        { class: 'panel narrow setup' },
        h('h1', { text: 'New game' }),
        h('label', { class: 'field-label', attrs: { for: 'startup-name' }, text: 'Startup name (optional)' }),
        startupInput,
        h('p', { class: 'muted small field-hint', attrs: { id: 'startup-hint' }, text: `Leave it blank to keep "${cfg.appName}". Up to ${MAX_STARTUP_NAME} characters.` }),
        h('label', { class: 'field-label', attrs: { for: 'founder-name' }, text: 'Founder name (optional)' }),
        founderInput,
        founderHint,
        h('p', { class: 'muted small', text: 'Both names stay on this device.' }),
        h(
          'div',
          { class: 'actions' },
          button('Back', () => navigate('title'), 'btn ghost'),
          button([launchText, icon('rocket')], start, 'btn primary'),
        ),
      ),
    ),
  );
  setKeyHandler((e) => {
    if (e.key === 'Enter' && (e.target as HTMLElement).tagName !== 'BUTTON') {
      e.preventDefault();
      start();
    }
  });
  focusHeading(root);
}

export function renderError(root: HTMLElement, file: string, message: string): void {
  root.replaceChildren(
    h(
      'main',
      { class: 'screen page' },
      h(
        'article',
        { class: 'panel narrow error-panel' },
        h('h1', { text: 'The game could not load its content' }),
        h('p', null, 'Problem in ', h('code', { text: file }), ':'),
        h('pre', { class: 'error-box', text: message }),
        h('p', {
          class: 'muted',
          text: 'Common JSON mistakes: a missing comma between items, a comma after the last item, or curly “smart quotes” instead of straight quotes. Run "npm run validate" for details.',
        }),
      ),
    ),
  );
}

registerScreen('title', renderTitle);
registerScreen('howto', renderHowTo);
registerScreen('credits', renderCredits);
registerScreen('setup', renderSetup);
