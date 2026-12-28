export interface RawViolation {
  rule: string;
  selector: string;
  html: string;
  message: string;
}

export interface RuleInfo {
  id: string;
  description: string;
}

export const RULES: RuleInfo[] = [
  { id: 'image-alt', description: 'Images must have an alt attribute; use alt="" when the image is decorative.' },
  { id: 'label', description: 'Form controls need an associated label, aria-label, aria-labelledby, or title.' },
  { id: 'button-name', description: 'Buttons need an accessible name from text, aria-label, or a labelled image.' },
  { id: 'link-name', description: 'Links need an accessible name from text, aria-label, title, or an image alt.' },
  { id: 'heading-order', description: 'Heading levels should not skip a level (for example h1 directly to h3).' },
  { id: 'duplicate-id', description: 'id attributes must be unique within a page.' },
  { id: 'html-has-lang', description: 'The html element must declare a lang attribute.' },
  { id: 'document-title', description: 'The document must have a non-empty title.' },
  { id: 'iframe-title', description: 'Iframes must have a title attribute.' },
  { id: 'positive-tabindex', description: 'Avoid positive tabindex values; they override the natural focus order.' },
  { id: 'contrast', description: 'Text contrast must meet WCAG AA: 4.5:1, or 3:1 for large text.' },
  { id: 'target-size', description: 'Interactive targets should be at least 24 by 24 CSS pixels, except inline links.' },
];

/**
 * Runs inside the browser page through Playwright's page.evaluate.
 * It must be fully self-contained: no imports and no module-scope references.
 */
export function pageAudit(): RawViolation[] {
  const violations: RawViolation[] = [];
  const seen = new Set<string>();

  interface Rgba {
    r: number;
    g: number;
    b: number;
    a: number;
  }

  function parseColor(value: string): Rgba | null {
    const match = /^rgba?\(([^)]+)\)$/.exec(value.trim());
    if (!match) return null;
    const parts = match[1]!.split(/[\s,/]+/).filter((part) => part.length > 0);
    if (parts.length < 3) return null;
    const channel = (part: string): number => {
      const n = part.endsWith('%') ? (parseFloat(part) / 100) * 255 : parseFloat(part);
      return Number.isFinite(n) ? Math.max(0, Math.min(255, Math.round(n))) : 0;
    };
    let alpha = 1;
    if (parts.length >= 4) {
      const raw = parts[3]!;
      const n = raw.endsWith('%') ? parseFloat(raw) / 100 : parseFloat(raw);
      alpha = Number.isFinite(n) ? Math.max(0, Math.min(1, n)) : 1;
    }
    return { r: channel(parts[0]!), g: channel(parts[1]!), b: channel(parts[2]!), a: alpha };
  }

  function blend(foreground: Rgba, background: Rgba): Rgba {
    const alpha = Math.max(0, Math.min(1, foreground.a));
    return {
      r: Math.round(foreground.r * alpha + background.r * (1 - alpha)),
      g: Math.round(foreground.g * alpha + background.g * (1 - alpha)),
      b: Math.round(foreground.b * alpha + background.b * (1 - alpha)),
      a: 1,
    };
  }

  function luminance(color: Rgba): number {
    const channel = (value: number): number => {
      const c = value / 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * channel(color.r) + 0.7152 * channel(color.g) + 0.0722 * channel(color.b);
  }

  function contrastRatio(foreground: Rgba, background: Rgba): number {
    const l1 = luminance(foreground);
    const l2 = luminance(background);
    const lighter = Math.max(l1, l2);
    const darker = Math.min(l1, l2);
    return (lighter + 0.05) / (darker + 0.05);
  }

  function effectiveBackground(el: Element): Rgba {
    const layers: Rgba[] = [];
    let node: Element | null = el;
    while (node) {
      const color = parseColor(window.getComputedStyle(node).backgroundColor);
      if (color && color.a > 0) layers.push(color);
      node = node.parentElement;
    }
    let result: Rgba = { r: 255, g: 255, b: 255, a: 1 };
    for (let i = layers.length - 1; i >= 0; i -= 1) {
      const layer = layers[i]!;
      result = {
        r: Math.round(layer.r * layer.a + result.r * (1 - layer.a)),
        g: Math.round(layer.g * layer.a + result.g * (1 - layer.a)),
        b: Math.round(layer.b * layer.a + result.b * (1 - layer.a)),
        a: 1,
      };
    }
    return result;
  }

  function isDisplayed(el: Element): boolean {
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || style.visibility === 'collapse') return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  function selectorFor(el: Element): string {
    if (el.id) return `#${el.id}`;
    const parts: string[] = [];
    let current: Element | null = el;
    while (current && current !== document.body && current !== document.documentElement) {
      const parent: Element | null = current.parentElement;
      if (!parent) break;
      const node: Element = current;
      const tag = node.tagName.toLowerCase();
      const sameTag: Element[] = Array.from(parent.children).filter(
        (child: Element) => child.tagName === node.tagName,
      );
      const index = sameTag.indexOf(node) + 1;
      const segment = sameTag.length > 1 ? `${tag}:nth-of-type(${index})` : tag;
      if (parent.id) {
        parts.unshift(`#${parent.id} > ${segment}`);
        break;
      }
      parts.unshift(segment);
      current = parent;
    }
    return parts.join(' > ') || el.tagName.toLowerCase();
  }

  function report(rule: string, el: Element, message: string): void {
    const selector = selectorFor(el);
    const key = `${rule}|${selector}`;
    if (seen.has(key)) return;
    seen.add(key);
    violations.push({ rule, selector, html: el.outerHTML.slice(0, 160), message });
  }

  function explicitName(el: Element): string {
    const ariaLabel = el.getAttribute('aria-label');
    if (ariaLabel && ariaLabel.trim() !== '') return ariaLabel.trim();
    const labelledBy = el.getAttribute('aria-labelledby');
    if (labelledBy) {
      const text = labelledBy
        .split(/\s+/)
        .map((id) => document.getElementById(id)?.textContent ?? '')
        .join(' ')
        .trim();
      if (text !== '') return text;
    }
    const title = el.getAttribute('title');
    if (title && title.trim() !== '') return title.trim();
    return '';
  }

  function accessibleName(el: Element): string {
    const explicit = explicitName(el);
    if (explicit !== '') return explicit;
    if (el.tagName.toLowerCase() === 'input') {
      const value = el.getAttribute('value');
      if (value && value.trim() !== '') return value.trim();
    }
    const text = (el.textContent ?? '').trim();
    if (text !== '') return text;
    const img = el.querySelector('img[alt]');
    if (img) {
      const alt = (img.getAttribute('alt') ?? '').trim();
      if (alt !== '') return alt;
    }
    return '';
  }

  // html-has-lang
  const lang = document.documentElement.getAttribute('lang');
  if (!lang || lang.trim() === '') {
    report('html-has-lang', document.documentElement, 'the html element has no lang attribute');
  }

  // document-title
  if (document.title.trim() === '') {
    report('document-title', document.documentElement, 'the document has no title');
  }

  // duplicate-id
  const idCounts = new Map<string, number>();
  for (const el of Array.from(document.querySelectorAll('[id]'))) {
    const id = el.getAttribute('id');
    if (!id) continue;
    const count = (idCounts.get(id) ?? 0) + 1;
    idCounts.set(id, count);
    if (count > 1) report('duplicate-id', el, `id "${id}" is used more than once`);
  }

  // heading-order
  let previousLevel = 0;
  for (const heading of Array.from(document.querySelectorAll('h1, h2, h3, h4, h5, h6'))) {
    if (!isDisplayed(heading)) continue;
    const level = Number(heading.tagName.slice(1));
    if (previousLevel > 0 && level > previousLevel + 1) {
      report('heading-order', heading, `heading level jumps from h${previousLevel} to h${level}`);
    }
    previousLevel = level;
  }

  // image-alt
  for (const img of Array.from(document.querySelectorAll('img'))) {
    if (!img.hasAttribute('alt')) report('image-alt', img, 'image is missing an alt attribute');
  }

  // label
  for (const control of Array.from(document.querySelectorAll('input, select, textarea'))) {
    if (control.tagName.toLowerCase() === 'input') {
      const type = (control.getAttribute('type') ?? 'text').toLowerCase();
      if (['hidden', 'submit', 'button', 'reset', 'image'].includes(type)) continue;
    }
    if (!isDisplayed(control)) continue;
    const labels = (control as HTMLInputElement).labels;
    const hasLabel = labels !== null && labels.length > 0;
    if (!hasLabel && explicitName(control) === '') {
      report('label', control, 'form control has no associated label or accessible name');
    }
  }

  // button-name
  for (const button of Array.from(document.querySelectorAll('button, [role="button"]'))) {
    if (!isDisplayed(button)) continue;
    if (accessibleName(button) === '') report('button-name', button, 'button has no accessible name');
  }

  // link-name
  for (const link of Array.from(document.querySelectorAll('a[href]'))) {
    if (!isDisplayed(link)) continue;
    if (accessibleName(link) === '') report('link-name', link, 'link has no accessible name');
  }

  // iframe-title
  for (const frame of Array.from(document.querySelectorAll('iframe'))) {
    const title = frame.getAttribute('title');
    if (!title || title.trim() === '') report('iframe-title', frame, 'iframe has no title attribute');
  }

  // positive-tabindex
  for (const el of Array.from(document.querySelectorAll('[tabindex]'))) {
    const value = Number(el.getAttribute('tabindex'));
    if (Number.isFinite(value) && value > 0) {
      report('positive-tabindex', el, `tabindex="${value}" overrides the natural focus order`);
    }
  }

  // target-size
  const interactive = 'a[href], button, input:not([type="hidden"]), select, textarea, [role="button"], [role="link"]';
  for (const el of Array.from(document.querySelectorAll(interactive))) {
    if (!isDisplayed(el)) continue;
    const style = window.getComputedStyle(el);
    if (el.tagName.toLowerCase() === 'a' && style.display === 'inline') continue;
    const rect = el.getBoundingClientRect();
    if (rect.width < 24 || rect.height < 24) {
      report(
        'target-size',
        el,
        `interactive target is ${Math.round(rect.width)}x${Math.round(rect.height)}px, below 24x24px`,
      );
    }
  }

  // contrast
  for (const el of Array.from(document.querySelectorAll('body *'))) {
    const tag = el.tagName.toLowerCase();
    if (['script', 'style', 'noscript', 'svg', 'path', 'option', 'title'].includes(tag)) continue;
    if (el.closest('svg')) continue;
    const hasText = Array.from(el.childNodes).some(
      (node) => node.nodeType === 3 && (node.textContent ?? '').trim() !== '',
    );
    if (!hasText) continue;
    if (!isDisplayed(el)) continue;
    const style = window.getComputedStyle(el);
    const foreground = parseColor(style.color);
    if (!foreground) continue;
    const background = effectiveBackground(el);
    const effectiveForeground = foreground.a < 1 ? blend(foreground, background) : foreground;
    const ratio = contrastRatio(effectiveForeground, background);
    const fontSize = parseFloat(style.fontSize || '16') || 16;
    const fontWeight = Number.parseInt(style.fontWeight, 10) || 400;
    const large = fontSize >= 24 || (fontSize >= 18.66 && fontWeight >= 700);
    const minimum = large ? 3 : 4.5;
    if (ratio + 0.02 < minimum) {
      report(
        'contrast',
        el,
        `text contrast ${ratio.toFixed(2)}:1 is below ${minimum}:1 for ${large ? 'large' : 'normal'} text`,
      );
    }
  }

  return violations;
}
