import type { BaselineDiff, BaselineViolation } from './baseline.js';
import type { PageResult } from './crawl.js';
import { RULES } from './page-audit.js';

export interface AuditReportInput {
  startUrl: string;
  pages: PageResult[];
  diff: BaselineDiff;
  baselineNote?: string;
}

function pageErrors(pages: PageResult[]): PageResult[] {
  return pages.filter((page) => page.error !== undefined);
}

function escapeCell(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\n/g, ' ');
}

export function formatText(input: AuditReportInput): string {
  const errors = pageErrors(input.pages);
  const total = input.pages.reduce((sum, page) => sum + page.violations.length, 0);
  const lines: string[] = [];
  lines.push(
    `a11ycheck: ${input.pages.length} pages, ${total} violations ` +
      `(${input.diff.newViolations.length} new, ${input.diff.existing.length} existing, ${input.diff.fixed.length} fixed)`,
  );
  if (input.baselineNote) lines.push(`  baseline: ${input.baselineNote}`);
  for (const violation of input.diff.newViolations) {
    lines.push(`  NEW ${violation.rule}  ${violation.page}  ${violation.selector}`);
    lines.push(`      ${violation.message}`);
  }
  for (const page of errors) {
    lines.push(`  ERROR ${page.url}: ${page.error}`);
  }
  if (input.diff.newViolations.length === 0) lines.push('  No new violations.');
  return lines.join('\n');
}

export function formatMarkdown(input: AuditReportInput): string {
  const errors = pageErrors(input.pages);
  const total = input.pages.reduce((sum, page) => sum + page.violations.length, 0);
  const lines: string[] = [];
  lines.push('# a11ycheck report', '');
  lines.push(`- Start URL: ${input.startUrl}`);
  lines.push(`- Pages checked: ${input.pages.length}`);
  lines.push(`- Violations: ${total}`);
  lines.push(
    `- Compared with baseline: ${input.diff.newViolations.length} new, ${input.diff.existing.length} existing, ${input.diff.fixed.length} fixed`,
  );
  if (input.baselineNote) lines.push(`- Baseline: ${input.baselineNote}`);
  lines.push('');

  lines.push('## New violations', '');
  if (input.diff.newViolations.length === 0) {
    lines.push('No new violations.');
  } else {
    lines.push('| Rule | Page | Selector | Message |');
    lines.push('| --- | --- | --- | --- |');
    for (const violation of input.diff.newViolations) {
      lines.push(
        `| \`${violation.rule}\` | ${escapeCell(violation.page)} | \`${escapeCell(violation.selector)}\` | ${escapeCell(violation.message)} |`,
      );
    }
  }
  lines.push('');

  if (input.diff.fixed.length > 0) {
    lines.push('## Fixed since baseline', '');
    for (const violation of input.diff.fixed) {
      lines.push(`- \`${violation.rule}\` ${violation.page} ${violation.selector}`);
    }
    lines.push('');
  }

  if (errors.length > 0) {
    lines.push('## Page errors', '');
    for (const page of errors) {
      lines.push(`- ${page.url}: ${page.error}`);
    }
    lines.push('');
  }

  return lines.join('\n');
}

export function violationsByPage(violations: BaselineViolation[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const violation of violations) counts[violation.page] = (counts[violation.page] ?? 0) + 1;
  return counts;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function violationTable(violations: BaselineViolation[]): string {
  const rows = violations
    .map(
      (violation) =>
        `<tr><td><code>${escapeHtml(violation.rule)}</code></td>` +
        `<td>${escapeHtml(violation.page)}</td>` +
        `<td><code>${escapeHtml(violation.selector)}</code></td>` +
        `<td>${escapeHtml(violation.message)}</td></tr>`,
    )
    .join('\n');
  return (
    '<table>\n<thead><tr><th>Rule</th><th>Page</th><th>Selector</th><th>Message</th></tr></thead>\n' +
    `<tbody>\n${rows}\n</tbody>\n</table>`
  );
}

const HTML_STYLE = `:root { color-scheme: light; }
* { box-sizing: border-box; }
body { margin: 0; padding: 32px 20px 48px; background: #f8fafc; color: #0b1220; font: 15px/1.6 system-ui, -apple-system, "Segoe UI", sans-serif; }
main { max-width: 960px; margin: 0 auto; }
h1 { margin: 0 0 6px; font-size: 28px; line-height: 1.25; letter-spacing: -0.02em; }
h2 { margin: 36px 0 10px; font-size: 19px; line-height: 1.3; }
p { margin: 0 0 12px; }
.url { color: #475569; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 13px; word-break: break-all; }
.summary { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: 12px; margin: 22px 0 8px; padding: 0; list-style: none; }
.summary li { padding: 12px 14px; border: 1px solid #dbe3ee; border-radius: 10px; background: #ffffff; }
.summary strong { display: block; font-size: 24px; line-height: 1.2; }
.summary span { color: #475569; font-size: 13px; }
.note { color: #475569; font-size: 13px; }
table { width: 100%; border-collapse: collapse; margin: 8px 0 16px; background: #ffffff; font-size: 13px; }
th, td { padding: 8px 10px; border: 1px solid #dbe3ee; text-align: left; vertical-align: top; }
th { background: #eef3f9; font-weight: 600; }
code { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px; }
.rules { margin: 8px 0 0; padding: 0; list-style: none; display: grid; gap: 6px; }
.rules li { padding: 8px 12px; border: 1px solid #dbe3ee; border-radius: 8px; background: #ffffff; }
.rules code { color: #0f766e; }
.empty { padding: 10px 12px; border: 1px solid #dbe3ee; border-radius: 8px; background: #ffffff; }
footer { margin-top: 40px; padding-top: 14px; border-top: 1px solid #dbe3ee; color: #475569; font-size: 12px; }
@media print { body { padding: 0; background: #ffffff; font-size: 11pt; } .summary li, .rules li, table, .empty { border-color: #cbd5e1; } h2 { page-break-after: avoid; } tr { page-break-inside: avoid; } }`;

export function formatHtml(input: AuditReportInput): string {
  const errors = pageErrors(input.pages);
  const total = input.pages.reduce((sum, page) => sum + page.violations.length, 0);
  const seenRules = new Set<string>();
  for (const violation of [...input.diff.newViolations, ...input.diff.existing]) {
    seenRules.add(violation.rule);
  }
  const ruleItems = [...seenRules]
    .map((rule) => {
      const description = RULES.find((item) => item.id === rule)?.description ?? 'No description available for this rule.';
      return `<li><code>${escapeHtml(rule)}</code> ${escapeHtml(description)}</li>`;
    })
    .join('\n');

  const parts: string[] = [];
  parts.push('<!DOCTYPE html>');
  parts.push('<html lang="en">');
  parts.push('<head>');
  parts.push('<meta charset="utf-8">');
  parts.push('<meta name="viewport" content="width=device-width, initial-scale=1">');
  parts.push(`<title>Accessibility audit report: ${escapeHtml(input.startUrl)}</title>`);
  parts.push(`<style>${HTML_STYLE}</style>`);
  parts.push('</head>');
  parts.push('<body>');
  parts.push('<main>');
  parts.push('<h1>Accessibility audit report</h1>');
  parts.push(`<p class="url">${escapeHtml(input.startUrl)}</p>`);

  parts.push('<ul class="summary">');
  parts.push(`<li><strong>${input.pages.length}</strong><span>pages checked</span></li>`);
  parts.push(`<li><strong>${total}</strong><span>violations in total</span></li>`);
  parts.push(`<li><strong>${input.diff.newViolations.length}</strong><span>new since baseline</span></li>`);
  parts.push(`<li><strong>${input.diff.existing.length}</strong><span>already in baseline</span></li>`);
  parts.push(`<li><strong>${input.diff.fixed.length}</strong><span>fixed since baseline</span></li>`);
  parts.push('</ul>');
  if (input.baselineNote) parts.push(`<p class="note">Baseline: ${escapeHtml(input.baselineNote)}</p>`);

  parts.push('<h2>New violations</h2>');
  if (input.diff.newViolations.length === 0) {
    parts.push('<p class="empty">No new violations.</p>');
  } else {
    parts.push(violationTable(input.diff.newViolations));
  }

  if (ruleItems.length > 0) {
    parts.push('<h2>What these rules mean</h2>');
    parts.push(`<ul class="rules">\n${ruleItems}\n</ul>`);
  }

  if (input.diff.existing.length > 0) {
    parts.push('<h2>Already in the baseline</h2>');
    parts.push(violationTable(input.diff.existing));
  }

  if (input.diff.fixed.length > 0) {
    parts.push('<h2>Fixed since baseline</h2>');
    parts.push('<ul>');
    for (const violation of input.diff.fixed) {
      parts.push(
        `<li><code>${escapeHtml(violation.rule)}</code> ${escapeHtml(violation.page)} <code>${escapeHtml(violation.selector)}</code></li>`,
      );
    }
    parts.push('</ul>');
  }

  if (errors.length > 0) {
    parts.push('<h2>Page errors</h2>');
    parts.push('<ul>');
    for (const page of errors) {
      parts.push(`<li>${escapeHtml(page.url)}: ${escapeHtml(page.error ?? '')}</li>`);
    }
    parts.push('</ul>');
  }

  parts.push(
    '<footer>Generated by a11ycheck, an open-source tool from Logismiko Labs. ' +
      '<a href="https://logismikolabs.github.io/a11ycheck/">Documentation</a> · ' +
      '<a href="https://github.com/logismikolabs/a11ycheck">Source</a></footer>',
  );
  parts.push('</main>');
  parts.push('</body>');
  parts.push('</html>');
  return `${parts.join('\n')}\n`;
}
