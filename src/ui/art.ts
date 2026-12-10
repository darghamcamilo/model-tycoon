// Procedural card art: dark gradient, grid, orbit rings and a big glowing icon.
// Everything is drawn from shapes so there are no copyrighted images.
import { ICONS } from '../icons.ts';
import { safeColor } from './dom.ts';

function seeded(seedText: string): () => number {
  let s = 0;
  for (let i = 0; i < seedText.length; i++) s = (s * 31 + seedText.charCodeAt(i)) >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function cardArt(iconName: string | undefined, color: string | undefined, seed: string): string {
  const c = safeColor(color);
  const rnd = seeded(seed);
  const id = 'g' + Math.floor(rnd() * 1e9).toString(36);
  const dots = Array.from({ length: 14 }, () => {
    const x = Math.round(rnd() * 400);
    const y = Math.round(rnd() * 170);
    const r = (rnd() * 2.2 + 0.6).toFixed(1);
    return `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" opacity="${(rnd() * 0.5 + 0.2).toFixed(2)}"/>`;
  }).join('');
  const rings = Array.from({ length: 3 }, (_, i) => {
    const r = 42 + i * 26 + Math.round(rnd() * 8);
    return `<circle cx="200" cy="85" r="${r}" fill="none" stroke="${c}" stroke-opacity="${0.35 - i * 0.09}" stroke-dasharray="${2 + i * 3} ${6 + i * 4}"/>`;
  }).join('');
  const body = (iconName && ICONS[iconName]) || ICONS.sparkle;
  return `<svg viewBox="0 0 400 170" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
  <defs>
    <linearGradient id="${id}b" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0d1428"/><stop offset="1" stop-color="#060912"/></linearGradient>
    <radialGradient id="${id}r" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="${c}" stop-opacity="0.45"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient>
    <pattern id="${id}p" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" fill="none" stroke="${c}" stroke-opacity="0.09"/></pattern>
  </defs>
  <rect width="400" height="170" fill="url(#${id}b)"/>
  <rect width="400" height="170" fill="url(#${id}p)"/>
  <circle cx="200" cy="85" r="110" fill="url(#${id}r)"/>
  ${rings}${dots}
  <g transform="translate(164 49) scale(3)" fill="none" stroke="${c}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" class="art-icon">${body}</g>
</svg>`;
}

/** Founder silhouette for the magazine cover. */
export function founderArt(color: string): string {
  const c = safeColor(color);
  return `<svg viewBox="0 0 300 300" aria-hidden="true" focusable="false">
  <defs><radialGradient id="fg" cx="0.5" cy="0.45" r="0.55"><stop offset="0" stop-color="${c}" stop-opacity="0.55"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient></defs>
  <circle cx="150" cy="140" r="140" fill="url(#fg)"/>
  <circle cx="150" cy="140" r="118" fill="none" stroke="${c}" stroke-opacity="0.5" stroke-dasharray="3 9"/>
  <path d="M150 62c-25 0-42 19-42 44 0 27 18 50 42 50s42-23 42-50c0-25-17-44-42-44z" fill="#0a0f1e" stroke="${c}" stroke-width="3"/>
  <path d="M58 300c4-62 42-104 92-104s88 42 92 104z" fill="#0a0f1e" stroke="${c}" stroke-width="3"/>
  <path d="M128 196l22 34 22-34" fill="none" stroke="${c}" stroke-width="3" stroke-linejoin="round"/>
  <rect x="196" y="228" width="58" height="42" rx="6" fill="#0a0f1e" stroke="${c}" stroke-width="3"/>
  <path d="M208 254l10-10 8 7 16-14" fill="none" stroke="${c}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;
}
