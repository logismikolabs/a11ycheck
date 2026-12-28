import { describe, expect, it } from 'vitest';
import { buildBaseline, countByRule, diffBaseline, flattenAudit, violationKey } from '../src/baseline.js';
import type { AuditResult } from '../src/crawl.js';
import { normalizePageUrl, sameOriginLinks } from '../src/links.js';
import { RULES } from '../src/page-audit.js';
import { formatHtml, formatMarkdown, formatText, violationsByPage } from '../src/report.js';

function violation(rule: string, selector: string, message = 'message') {
  return { rule, selector, html: `<div id="${selector}">`, message };
}

function auditOf(pages: Array<{ url: string; violations: ReturnType<typeof violation>[] }>): AuditResult {
  return { startUrl: 'https://app.test/', pages };
}

describe('crawl links', () => {
  it('normalises page URLs and drops non-HTTP and static file links', () => {
    expect(normalizePageUrl('/pricing', 'https://app.test/')).toBe('https://app.test/pricing');
    expect(normalizePageUrl('https://app.test/about/#team', 'https://app.test/')).toBe('https://app.test/about');
    expect(normalizePageUrl('https://app.test/', 'https://app.test/')).toBe('https://app.test/');
    expect(normalizePageUrl('mailto:hello@app.test', 'https://app.test/')).toBeUndefined();
    expect(normalizePageUrl('/logo.png', 'https://app.test/')).toBeUndefined();
    expect(normalizePageUrl('javascript:void(0)', 'https://app.test/')).toBeUndefined();
  });

  it('keeps unique same-origin links only', () => {
    const links = sameOriginLinks(
      'https://app.test/',
      ['/about', '/about#team', 'https://app.test/pricing?plan=pro', 'https://other.test/x', 'mailto:a@b.c', '/logo.svg'],
      'https://app.test',
    );
    expect(links).toEqual(['https://app.test/about', 'https://app.test/pricing?plan=pro']);
  });
});

describe('baseline diffing', () => {
  const baselineAudit = auditOf([
    { url: 'https://app.test/', violations: [violation('contrast', 'p:first-of-type'), violation('label', 'input')] },
  ]);

  it('flattens audits into baseline violations keyed by page, rule and selector', () => {
    const flat = flattenAudit(baselineAudit);
    expect(flat).toHaveLength(2);
    expect(violationKey(flat[0]!)).toBe('https://app.test/|contrast|p:first-of-type');
    expect(countByRule(flat)).toEqual({ contrast: 1, label: 1 });
    expect(violationsByPage(flat)).toEqual({ 'https://app.test/': 2 });
  });

  it('reports new, existing and fixed violations', () => {
    const baseline = buildBaseline(baselineAudit, '2026-01-01T00:00:00.000Z');
    const current = auditOf([
      {
        url: 'https://app.test/',
        violations: [violation('contrast', 'p:first-of-type', 'ratio changed'), violation('image-alt', 'img')],
      },
    ]);
    const diff = diffBaseline(baseline, flattenAudit(current));
    expect(diff.newViolations.map((item) => item.rule)).toEqual(['image-alt']);
    expect(diff.existing.map((item) => item.rule)).toEqual(['contrast']);
    expect(diff.fixed.map((item) => item.rule)).toEqual(['label']);
  });

  it('treats everything as new when there is no baseline', () => {
    const diff = diffBaseline(undefined, flattenAudit(baselineAudit));
    expect(diff.newViolations).toHaveLength(2);
    expect(diff.existing).toEqual([]);
    expect(diff.fixed).toEqual([]);
  });
});

describe('rules and reports', () => {
  it('lists unique, documented rule ids', () => {
    const ids = RULES.map((rule) => rule.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain('contrast');
    expect(ids).toContain('target-size');
    expect(RULES.every((rule) => rule.description.length > 10)).toBe(true);
  });

  it('renders text and markdown reports', () => {
    const baseline = buildBaseline(
      auditOf([{ url: 'https://app.test/', violations: [violation('label', 'input')] }]),
      '2026-01-01T00:00:00.000Z',
    );
    const current = auditOf([{ url: 'https://app.test/', violations: [violation('contrast', 'p')] }]);
    const diff = diffBaseline(baseline, flattenAudit(current));
    const input = {
      startUrl: 'https://app.test/',
      pages: current.pages,
      diff,
      baselineNote: 'compared with the baseline',
    };

    const text = formatText(input);
    expect(text).toContain('1 pages, 1 violations');
    expect(text).toContain('NEW contrast');
    expect(text).toContain('1 new, 0 existing, 1 fixed');

    const markdown = formatMarkdown(input);
    expect(markdown).toContain('# a11ycheck report');
    expect(markdown).toContain('## New violations');
    expect(markdown).toContain('`contrast`');
    expect(markdown).toContain('## Fixed since baseline');
  });

  it('renders a self-contained HTML report and escapes content', () => {
    const baseline = buildBaseline(
      auditOf([{ url: 'https://app.test/', violations: [violation('label', 'input')] }]),
      '2026-01-01T00:00:00.000Z',
    );
    const current = auditOf([
      { url: 'https://app.test/', violations: [violation('contrast', 'p', '<script>alert(1)</script>')] },
    ]);
    const diff = diffBaseline(baseline, flattenAudit(current));
    const html = formatHtml({ startUrl: 'https://app.test/', pages: current.pages, diff });

    expect(html.startsWith('<!DOCTYPE html>')).toBe(true);
    expect(html).toContain('Accessibility audit report');
    expect(html).toContain('<strong>1</strong><span>pages checked</span>');
    expect(html).toContain('<strong>1</strong><span>new since baseline</span>');
    expect(html).toContain('<strong>1</strong><span>fixed since baseline</span>');
    expect(html).toContain('Text contrast must meet WCAG AA');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).not.toContain('<script>alert(1)</script>');
  });
});
