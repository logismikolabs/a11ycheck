<p align="center">
  <img src="./assets/social-preview.svg" alt="a11ycheck by Logismiko Labs: accessibility regression gate for web apps" width="100%" />
</p>

# a11ycheck

> Accessibility regression gate for web apps: crawl pages with Playwright, run zero-key local checks (contrast, labels, alt text, heading order, positive tabindex, target sizes), save a baseline, and fail only on new violations.

<p align="center">
  <img src="https://img.shields.io/badge/TypeScript-7.0-3178C6?logo=typescript&logoColor=white" alt="TypeScript 7.0" />
  <img src="https://img.shields.io/badge/Playwright-1.66-2EAD33?logo=playwright&logoColor=white" alt="Playwright 1.66" />
  <img src="https://img.shields.io/badge/Checks-12-0D9488" alt="12 checks" />
  <img src="https://img.shields.io/badge/Node.js-%E2%89%A520-339933?logo=node.js&logoColor=white" alt="Node.js >= 20" />
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-0D9488" alt="License: MIT" /></a>
  <a href="https://github.com/logismikolabs"><img src="https://img.shields.io/badge/by-Logismiko_Labs-0B1220?logo=github&logoColor=2DD4BF" alt="by Logismiko Labs" /></a>
  <a href="https://github.com/logismikolabs/a11ycheck/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/logismikolabs/a11ycheck/ci.yml?branch=main" alt="CI" /></a>
  <a href="https://www.npmjs.com/package/@logismikolabs/a11ycheck"><img src="https://img.shields.io/npm/v/@logismikolabs/a11ycheck?label=npm" alt="npm version" /></a>
  <a href="https://github.com/logismikolabs/a11ycheck/releases"><img src="https://img.shields.io/github/v/release/logismikolabs/a11ycheck" alt="Latest release" /></a>
</p>

<p align="center">
  <a href="https://logismikolabs.github.io/a11ycheck/"><img src="https://img.shields.io/badge/Documentation-334155?style=for-the-badge" alt="Documentation" /></a>
  <a href="#quick-start"><img src="https://img.shields.io/badge/Quick_Start-0F766E?style=for-the-badge" alt="Quick Start" /></a>
  <a href="#rules"><img src="https://img.shields.io/badge/Rules-334155?style=for-the-badge" alt="Rules" /></a>
  <a href="#library"><img src="https://img.shields.io/badge/Library-334155?style=for-the-badge" alt="Library" /></a>
</p>

`a11ycheck` is a TypeScript CLI and library for stopping accessibility regressions in CI without adding a paid service or a large rules engine. It crawls same-origin pages of a running app with headless Chromium, runs twelve local checks inside the page, stores known violations in a baseline file, and exits non-zero only when a page introduces a new violation.

## Rules

| Rule | Checks |
| --- | --- |
| `image-alt` | Every `img` has an `alt` attribute (`alt=""` for decorative images) |
| `label` | `input`, `select`, and `textarea` controls have a label, `aria-label`, `aria-labelledby`, or `title` |
| `button-name` | Buttons and `[role=button]` have an accessible name |
| `link-name` | Links have an accessible name from text, `aria-label`, `title`, or an image `alt` |
| `heading-order` | Visible headings do not skip a level (h1 directly to h3) |
| `duplicate-id` | `id` attributes are unique on the page |
| `html-has-lang` | The `html` element declares `lang` |
| `document-title` | The document has a non-empty title |
| `iframe-title` | Iframes have a `title` attribute |
| `positive-tabindex` | No `tabindex` greater than 0 |
| `contrast` | Text contrast meets WCAG AA: 4.5:1, or 3:1 for large text (24px, or 18.66px bold) |
| `target-size` | Interactive targets are at least 24 by 24 CSS pixels, except inline links |

## Installation

Install from npm (Playwright comes from the npm registry), then install Chromium once:

```bash
npm install -D @logismikolabs/a11ycheck
npx playwright install chromium
```

Or run it without installing it first:

```bash
npx @logismikolabs/a11ycheck --help
```

Or run directly from source:

```bash
git clone https://github.com/logismikolabs/a11ycheck.git
cd a11ycheck
npm install
npx playwright install chromium
npm run build
node dist/cli.js --help
```

The package publishes an `a11ycheck` bin when installed. Chromium is needed only for the `audit` command; the library's pure helpers have no browser dependency.

## GitHub Actions

```yaml
- uses: logismikolabs/a11ycheck@v0.1.0
  with:
    args: audit http://localhost:3000/ --baseline .a11ycheck/baseline.json --report a11ycheck.md
```

The action installs Chromium before it runs. `args` is passed straight to the `a11ycheck` CLI, and `version` selects the npm release to run (default `latest`).

## Quick start

Create a baseline once against the running app, commit it, then fail CI only on new violations:

```bash
a11ycheck audit http://localhost:3000/ --update-baseline --baseline .a11ycheck/baseline.json

# later, in CI
a11ycheck audit http://localhost:3000/ --baseline .a11ycheck/baseline.json --report a11ycheck.md
```

Options:

| Flag | Default | Meaning |
| --- | --- | --- |
| `--baseline <file>` | `.a11ycheck/baseline.json` | Baseline of known violations |
| `--update-baseline` | off | Write the current violations as the new baseline (exits 0) |
| `--max-pages <n>` | `25` | Stop crawling after this many pages |
| `--viewport <w>x<h>` | `1280x800` | Viewport used for layout and contrast checks |
| `--timeout <ms>` | `15000` | Per-page navigation timeout |
| `--ignore-rule <id>` | none | Leave a rule out of the report (repeatable) |
| `--report <file>` | none | Write a Markdown report |
| `--html <file>` | none | Write a self-contained HTML report for sharing or printing |
| `--json <file>` | none | Write machine-readable pages and diff |
| `--fail-on new\|any` | `new` | Fail on new violations only, or on any violation |

The command exits `1` when the selected failure mode finds violations, `0` otherwise, and `2` on usage errors.

A violation's identity in the baseline is the page URL plus rule id plus CSS selector. A changed contrast ratio on the same element therefore stays "existing" rather than turning into a new violation.

## Library

```ts
import { auditSite, buildBaseline, diffBaseline, flattenAudit } from '@logismikolabs/a11ycheck';

const audit = await auditSite({ startUrl: 'http://localhost:3000/', maxPages: 10 });
const diff = diffBaseline(previousBaseline, flattenAudit(audit));
if (diff.newViolations.length > 0) process.exitCode = 1;
```

Exports: `auditSite`, `pageAudit` (the in-page function), `RULES`, `normalizePageUrl`, `sameOriginLinks`, `buildBaseline`, `flattenAudit`, `diffBaseline`, `violationKey`, `loadBaseline`, `saveBaseline`, `countByRule`, `violationsByPage`, `formatText`, `formatMarkdown`, plus the `RawViolation`, `Baseline`, `BaselineDiff`, `PageResult`, and `AuditResult` types.

## Limits, stated plainly

- **This is a focused regression gate, not a full WCAG audit.** It implements the twelve rules above. ARIA role/state validation, keyboard trap detection, form error messaging, live regions, reading order, and media captions are not checked.
- **Contrast is computed from computed styles.** The effective background is built from ancestor `background-color` values composited over white. Text over a gradient, photo, video, or translucent overlay is approximated and can produce false passes or false positives.
- **Only rendered content is checked.** Hidden elements (`display: none`, zero size) are skipped. Content behind tabs or dialogs is only seen if the crawl opens it.
- **The crawler follows same-origin links.** It does not submit forms, click buttons, read authenticated flows, or open sitemaps. Links that look like static files (with a file extension) are skipped.
- **Inline links are exempt from target-size**, per WCAG 2.2's inline exception; links styled as inline-block or block are measured.
- **`placeholder` is not accepted as a label.** A control with only a placeholder is reported.
- **Rule ids are stable** and can be ignored with `--ignore-rule` when a finding is intentional.

## Ecosystem

- [Documentation site](https://logismikolabs.github.io/a11ycheck/): features, workflow, and quick start.
- Writing: [Visual QA with screencheck](https://logismikolabs.com/writing/visual-qa-with-screencheck.html) and [Visual testing dark mode](https://logismikolabs.com/writing/visual-testing-dark-mode.html).
- [Logismiko Labs](https://github.com/logismikolabs): the other open-source tools and standards from this studio.
- Need help fixing what these checks find? See [Logismiko Labs services](https://logismikolabs.com/#services).

## Development

```bash
npm run typecheck
npm run typecheck:tests
npm run build
npm test
```

## Changelog

See [CHANGELOG.md](./CHANGELOG.md) for release history.

## License

MIT © [logismikolabs](https://github.com/logismikolabs)

---

<p align="center">
  <a href="https://github.com/logismikolabs">
    <img src="./assets/logismikolabs.jpg" alt="Logismiko Labs: Measured tools for shipping software." width="560" />
  </a>
</p>
<p align="center">
  Built and maintained by <a href="https://github.com/logismikolabs"><strong>Logismiko Labs</strong></a> · <a href="mailto:logismikolabs@gmail.com">logismikolabs@gmail.com</a>
</p>
