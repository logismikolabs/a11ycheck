/**
 * Normalise a discovered link to the URL key used for crawling.
 * Returns undefined for non-HTTP links and links that look like static files.
 */
export function normalizePageUrl(href: string, baseUrl: string): string | undefined {
  let url: URL;
  try {
    url = new URL(href, baseUrl);
  } catch {
    return undefined;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return undefined;
  url.hash = '';
  if (/\.[a-z0-9]{2,5}$/i.test(url.pathname)) return undefined;
  const path = url.pathname.replace(/\/+$/, '') || '/';
  return `${url.origin}${path}${url.search}`;
}

/** Resolve and filter links found on a page to same-origin crawl candidates. */
export function sameOriginLinks(pageUrl: string, hrefs: string[], origin: string): string[] {
  const seen = new Set<string>();
  const links: string[] = [];
  for (const href of hrefs) {
    const normalized = normalizePageUrl(href, pageUrl);
    if (!normalized) continue;
    let parsed: URL;
    try {
      parsed = new URL(normalized);
    } catch {
      continue;
    }
    if (parsed.origin !== origin) continue;
    if (seen.has(normalized)) continue;
    seen.add(normalized);
    links.push(normalized);
  }
  return links;
}
