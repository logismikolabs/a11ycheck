# Changelog

All notable changes to this project will be documented in this file.

## 0.1.0 - 2026-12-28

- Initial release of `a11ycheck`: same-origin Playwright crawl with twelve in-page checks (image alt text, form labels, button and link names, heading order, duplicate ids, html lang, document title, iframe titles, positive tabindex, target size, and WCAG AA text contrast).
- Baseline diffing keyed by page, rule, and selector so only new violations fail the build, with fixed-violation reporting.
- Terminal, Markdown, and JSON output, page and viewport limits, rule ignore list, and `--fail-on new` or `--fail-on any`.
