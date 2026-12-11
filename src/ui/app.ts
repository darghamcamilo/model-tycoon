// Shared app context and navigation.
import type { Content, GameState } from '../types.ts';
import type { Issue } from '../validate.ts';
import { load, remove, save } from '../storage.ts';
import { isUsableSave, upgradeSave } from '../engine.ts';

export type Screen = 'title' | 'howto' | 'credits' | 'setup' | 'game' | 'ending' | 'recap';

export const ctx = {
  content: null as unknown as Content,
  issues: [] as Issue[],
  state: null as GameState | null,
  debug: false,
  /** Debug only: show meter effects on choices. */
  showEffects: false,
  screen: 'title' as Screen,
};

const renderers = new Map<Screen, (root: HTMLElement) => void>();
export function registerScreen(screen: Screen, fn: (root: HTMLElement) => void): void {
  renderers.set(screen, fn);
}

let keyHandler: ((e: KeyboardEvent) => void) | null = null;
export function setKeyHandler(fn: ((e: KeyboardEvent) => void) | null): void {
  keyHandler = fn;
}
document.addEventListener('keydown', (e) => {
  if (document.querySelector('dialog[open]')) return;
  const t = e.target as HTMLElement | null;
  if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  keyHandler?.(e);
});

export function navigate(screen: Screen): void {
  ctx.screen = screen;
  setKeyHandler(null);
  const root = document.getElementById('app')!;
  root.replaceChildren();
  root.dataset.screen = screen;
  renderers.get(screen)?.(root);
  window.scrollTo({ top: 0 });
}

export function saveGame(): void {
  if (ctx.state) save('game', ctx.state);
}

export function loadSavedGame(): GameState | null {
  const raw = load<unknown>('game');
  return isUsableSave(raw, ctx.content) ? upgradeSave(raw) : null;
}

export function hasSavedGame(): boolean {
  const s = loadSavedGame();
  return !!s && s.phase !== 'ended';
}

export function clearSavedGame(): void {
  remove('game');
}
