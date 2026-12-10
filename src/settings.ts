import { load, save } from './storage.ts';

export type TextSize = 'normal' | 'large' | 'xlarge';
export interface Settings {
  textSize: TextSize;
  reducedMotion: boolean;
  highContrast: boolean;
}

function systemPrefersReducedMotion(): boolean {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

export let settings: Settings = {
  textSize: 'normal',
  reducedMotion: systemPrefersReducedMotion(),
  highContrast: false,
  ...(load<Partial<Settings>>('settings') ?? {}),
};

export function applySettings(): void {
  const root = document.documentElement;
  root.dataset.textSize = settings.textSize;
  root.classList.toggle('reduce-motion', settings.reducedMotion);
  root.classList.toggle('high-contrast', settings.highContrast);
}

export function updateSettings(patch: Partial<Settings>): void {
  settings = { ...settings, ...patch };
  save('settings', settings);
  applySettings();
}
