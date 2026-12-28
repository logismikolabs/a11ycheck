# Contributing to a11ycheck

Thank you for your interest in contributing to `a11ycheck`!

## Development Setup

1. Ensure Node.js `>= 20.11.0` is installed.
2. Run:

```bash
npm install
npx playwright install chromium
npm run typecheck
npm run typecheck:tests
npm run build
npm test
```

## Adding a Feature or Fix

- **In-page rules:** checks live in `src/page-audit.ts`. The `pageAudit` function is serialised into the browser by Playwright, so it must stay fully self-contained: no imports and no module-scope references. Document new rules in the README rules table and in `docs/index.html`.
- **Crawling and baselines:** same-origin link normalisation lives in `src/links.ts`, crawling in `src/crawl.ts`, and baseline diffing in `src/baseline.ts`. Baseline identity is page plus rule plus selector; changing it resets existing baselines.
- **Docs site:** update `docs/index.html` when behaviour changes; keep version strings and install commands in sync with `package.json` and the published npm release.
- **Style:** never use em dashes (`U+2014`) in prose, comments, or documentation. Always run `npm run typecheck`, `npm run build`, and `npm test` before opening a PR.
