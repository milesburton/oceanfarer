import type { Command } from '../sim/types.ts';

/** Things a button can ask for that are not orders to the ship. */
export type Ask =
  | { readonly ask: 'tab'; readonly to: string }
  | { readonly ask: 'plan'; readonly to: string }
  | { readonly ask: 'speed'; readonly to: number }
  | {
      readonly ask:
        | 'view'
        | 'zoom'
        | 'rest'
        | 'new'
        | 'confirm-new'
        | 'cancel-new'
        | 'auto'
        | 'start'
        | 'stock'
        /** Before and after a hazard. */
        | 'steer'
        | 'mate'
        | 'sail-on';
    };

const ENTITIES: Readonly<Record<string, string>> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};
export const escaped = (text: string): string => text.replace(/[&<>"']/g, (c) => ENTITIES[c] as string);

export interface Look {
  readonly disabled?: boolean;
  readonly pressed?: boolean;
  /** Said by screen readers in place of the label. */
  readonly name?: string;
  readonly className?: string;
  /** A shorter label for narrow screens. */
  readonly brief?: string;
}

export const button = (label: string, does: Command | Ask, look: Look = {}): string => {
  const { disabled = false, pressed, name = look.brief && label, className, brief } = look;
  return `<button type="button" data-does="${escaped(JSON.stringify(does))}"${disabled ? ' disabled' : ''}${
    pressed === undefined ? '' : ` aria-pressed="${pressed}"`
  }${name ? ` aria-label="${escaped(name)}"` : ''}${className ? ` class="${className}"` : ''}>${
    brief
      ? `<span class="full">${escaped(label)}</span><span class="brief">${escaped(brief)}</span>`
      : escaped(label)
  }</button>`;
};

export type Mood = 'good' | 'poor' | 'bad';

/** A bar from 0 to 1, with its value in words beside it. */
export const meter = (label: string, value: number, text: string, mood: Mood): string => {
  const share = Math.round(Math.min(1, Math.max(0, value)) * 100);
  return `<div class="meter ${mood}"><span>${escaped(label)}</span><i><b style="width:${share}%"></b></i><span>${escaped(text)}</span></div>`;
};

/** Changes a page to match new HTML while keeping the elements that stay, so focus and presses survive. */
export const morph = (from: Element, to: Element): void => {
  // The reader opens and closes `details`, so leave that alone.
  for (const { name } of [...from.attributes])
    if (!to.hasAttribute(name) && !(name === 'open' && from.tagName === 'DETAILS'))
      from.removeAttribute(name);
  for (const { name, value } of [...to.attributes])
    if (from.getAttribute(name) !== value) from.setAttribute(name, value);
  const wanted = [...to.childNodes];
  wanted.forEach((node, i) => {
    const old = from.childNodes[i];
    if (!old) from.append(node);
    else if (old instanceof Element && node instanceof Element && old.tagName === node.tagName)
      morph(old, node);
    else if (old.nodeType === Node.TEXT_NODE && node.nodeType === Node.TEXT_NODE) {
      if (old.nodeValue !== node.nodeValue) old.nodeValue = node.nodeValue;
    } else old.replaceWith(node);
  });
  while (from.childNodes.length > wanted.length) from.lastChild?.remove();
};

export const show = (element: Element, html: string): void => {
  const next = element.cloneNode(false) as Element;
  next.innerHTML = html;
  morph(element, next);
};
