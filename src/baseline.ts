import { readFile, writeFile } from 'node:fs/promises';
import type { AuditResult, PageResult } from './crawl.js';
import type { RawViolation } from './page-audit.js';

export interface BaselineViolation {
  rule: string;
  page: string;
  selector: string;
  message: string;
}

export interface Baseline {
  version: 1;
  createdAt: string;
  violations: BaselineViolation[];
}

export interface BaselineDiff {
  newViolations: BaselineViolation[];
  existing: BaselineViolation[];
  fixed: BaselineViolation[];
}

/** Identity of a violation: same rule on the same element of the same page. */
export function violationKey(violation: { rule: string; page: string; selector: string }): string {
  return `${violation.page}|${violation.rule}|${violation.selector}`;
}

export function flattenAudit(audit: Pick<AuditResult, 'pages'>): BaselineViolation[] {
  const flattened: BaselineViolation[] = [];
  for (const page of audit.pages) {
    for (const violation of page.violations) {
      flattened.push({
        rule: violation.rule,
        page: page.url,
        selector: violation.selector,
        message: violation.message,
      });
    }
  }
  return flattened;
}

export function buildBaseline(audit: Pick<AuditResult, 'pages'>, createdAt = new Date().toISOString()): Baseline {
  return { version: 1, createdAt, violations: flattenAudit(audit) };
}

export function diffBaseline(baseline: Baseline | undefined, current: BaselineViolation[]): BaselineDiff {
  if (!baseline) return { newViolations: current, existing: [], fixed: [] };

  const known = new Map<string, BaselineViolation>();
  for (const violation of baseline.violations) known.set(violationKey(violation), violation);

  const currentKeys = new Set<string>();
  const newViolations: BaselineViolation[] = [];
  const existing: BaselineViolation[] = [];

  for (const violation of current) {
    const key = violationKey(violation);
    currentKeys.add(key);
    if (known.has(key)) existing.push(violation);
    else newViolations.push(violation);
  }

  const fixed = baseline.violations.filter((violation) => !currentKeys.has(violationKey(violation)));
  return { newViolations, existing, fixed };
}

export async function loadBaseline(file: string): Promise<Baseline | undefined> {
  let text: string;
  try {
    text = await readFile(file, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw error;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text) as unknown;
  } catch (error) {
    throw new Error(`Cannot parse baseline ${file}: ${error instanceof Error ? error.message : String(error)}`);
  }
  if (typeof parsed !== 'object' || parsed === null) throw new Error(`Baseline ${file} must be a JSON object`);
  const record = parsed as { version?: unknown; violations?: unknown };
  if (record.version !== 1) throw new Error(`Baseline ${file} must have "version": 1`);
  if (!Array.isArray(record.violations)) throw new Error(`Baseline ${file} must have a "violations" array`);
  return parsed as Baseline;
}

export async function saveBaseline(file: string, baseline: Baseline): Promise<void> {
  await writeFile(file, `${JSON.stringify(baseline, null, 2)}\n`, 'utf8');
}

export function countByRule(violations: { rule: string }[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const violation of violations) counts[violation.rule] = (counts[violation.rule] ?? 0) + 1;
  return counts;
}

export type { PageResult, RawViolation };
