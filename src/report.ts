import type { BaselineDiff, BaselineViolation } from './baseline.js';
import type { PageResult } from './crawl.js';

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
