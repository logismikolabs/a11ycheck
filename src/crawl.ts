import { chromium } from 'playwright';
import { sameOriginLinks } from './links.js';
import { pageAudit } from './page-audit.js';
import type { RawViolation } from './page-audit.js';

export interface AuditOptions {
  startUrl: string;
  maxPages?: number;
  viewport?: { width: number; height: number };
  timeoutMs?: number;
  ignoreRules?: string[];
}

export interface PageResult {
  url: string;
  violations: RawViolation[];
  error?: string;
}

export interface AuditResult {
  startUrl: string;
  pages: PageResult[];
}

/**
 * Crawl same-origin pages starting at startUrl with headless Chromium and run
 * the local accessibility checks on each HTML page.
 */
export async function auditSite(options: AuditOptions): Promise<AuditResult> {
  const maxPages = options.maxPages ?? 25;
  const viewport = options.viewport ?? { width: 1280, height: 800 };
  const timeoutMs = options.timeoutMs ?? 15000;
  const start = new URL(options.startUrl);
  const origin = start.origin;
  const queue: string[] = [start.href];
  const visited = new Set<string>();
  const pages: PageResult[] = [];
  const ignore = new Set(options.ignoreRules ?? []);

  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport });
    const page = await context.newPage();

    while (queue.length > 0 && pages.length < maxPages) {
      const url = queue.shift()!;
      if (visited.has(url)) continue;
      visited.add(url);

      try {
        const response = await page.goto(url, { waitUntil: 'networkidle', timeout: timeoutMs });
        const contentType = response?.headers()['content-type'] ?? '';
        if (response && contentType !== '' && !contentType.includes('html')) continue;

        const hrefs = await page.evaluate(() =>
          Array.from(document.querySelectorAll('a[href]')).map((anchor) => (anchor as HTMLAnchorElement).href),
        );
        for (const link of sameOriginLinks(page.url(), hrefs, origin)) {
          if (!visited.has(link) && !queue.includes(link)) queue.push(link);
        }

        const found = await page.evaluate(pageAudit);
        const violations = ignore.size > 0 ? found.filter((violation) => !ignore.has(violation.rule)) : found;
        pages.push({ url, violations });
      } catch (error) {
        pages.push({
          url,
          violations: [],
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
  } finally {
    await browser.close();
  }

  return { startUrl: options.startUrl, pages };
}
