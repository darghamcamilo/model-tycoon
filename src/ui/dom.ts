import { iconSvg } from '../icons.ts';

type Child = Node | string | number | null | undefined | false | Child[];
type Props = {
  class?: string;
  text?: string;
  attrs?: Record<string, string | number | boolean | undefined>;
  style?: Record<string, string>;
  on?: Partial<Record<keyof HTMLElementEventMap, (e: Event) => void>>;
};

/** Small element builder. Text is always set with textContent (never innerHTML). */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Props | null = null,
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (props) {
    if (props.class) el.className = props.class;
    if (props.text !== undefined) el.textContent = props.text;
    if (props.attrs)
      for (const [k, v] of Object.entries(props.attrs)) {
        if (v === undefined || v === false) continue;
        el.setAttribute(k, v === true ? '' : String(v));
      }
    if (props.style) for (const [k, v] of Object.entries(props.style)) el.style.setProperty(k, v);
    if (props.on) for (const [k, fn] of Object.entries(props.on)) if (fn) el.addEventListener(k, fn);
  }
  append(el, children);
  return el;
}

function append(el: Element, children: Child[]): void {
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    if (Array.isArray(c)) append(el, c);
    else if (c instanceof Node) el.appendChild(c);
    else el.appendChild(document.createTextNode(String(c)));
  }
}

/** An icon from icons.ts (our own SVG strings, safe to inject). */
export function icon(name: string | undefined, cls = 'icon'): HTMLSpanElement {
  const span = document.createElement('span');
  span.className = 'icon-wrap';
  span.innerHTML = iconSvg(name, cls);
  return span;
}

export function button(
  label: Child,
  onClick: () => void,
  cls = 'btn',
  attrs: Record<string, string | number | boolean | undefined> = {},
): HTMLButtonElement {
  return h('button', { class: cls, attrs: { type: 'button', ...attrs }, on: { click: () => onClick() } }, label);
}

/** Renders text paragraphs. */
export function paras(list: string[], cls = ''): HTMLParagraphElement[] {
  return list.map((p) => h('p', { class: cls, text: p }));
}

/** Moves keyboard/screen-reader focus to the main heading of a new view. */
export function focusHeading(root: ParentNode): void {
  const el = root.querySelector<HTMLElement>('[data-autofocus]') ?? root.querySelector<HTMLElement>('h1, h2');
  if (!el) return;
  if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1');
  el.focus({ preventScroll: true });
}

const live = () => document.getElementById('live-region');
export function announce(text: string): void {
  const el = live();
  if (!el) return;
  el.textContent = '';
  window.setTimeout(() => (el.textContent = text), 50);
}

/** Only accept plain hex colors from content files. */
export function safeColor(c: string | undefined, fallback = '#2cf6c3'): string {
  return c && /^#[0-9a-fA-F]{3,8}$/.test(c) ? c : fallback;
}
