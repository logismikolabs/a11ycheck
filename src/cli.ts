#!/usr/bin/env node
import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { listFlag, numberFlag, parseCli, stringFlag } from './args.js';
import type { FlagKind } from './args.js';
import { buildBaseline, diffBaseline, flattenAudit, loadBaseline, saveBaseline } from './baseline.js';
import type { BaselineDiff } from './baseline.js';
import { auditSite } from './crawl.js';
import { RULES } from './page-audit.js';
import { formatHtml, formatMarkdown, formatText } from './report.js';

const USAGE = `a11ycheck <command> [options]

Commands:
  audit <url>        Crawl same-origin pages and run zero-key accessibility checks
  rules              List the checks this tool runs

audit options:
  --baseline <file>        Baseline JSON file (default: .a11ycheck/baseline.json)
  --update-baseline        Save the current violations as the new baseline
  --max-pages <n>          Maximum pages to audit (default: 25)
  --viewport <w>x<h>       Viewport size (default: 1280x800)
  --timeout <ms>           Per-page navigation timeout (default: 15000)
  --ignore-rule <id>       Rule id to leave out of the report (repeatable)
  --report <file>          Write a Markdown report
  --html <file>            Write a self-contained HTML report
  --json <file>            Write machine-readable results
  --fail-on <mode>         new (default) or any
  --help                   Show this help

Requires Chromium for Playwright: npx playwright install chromium`;

const SPEC: Record<string, FlagKind> = {
  help: 'boolean',
  baseline: 'string',
  'update-baseline': 'boolean',
  'max-pages': 'string',
  viewport: 'string',
  timeout: 'string',
  'ignore-rule': 'list',
  report: 'string',
  html: 'string',
  json: 'string',
  'fail-on': 'string',
};

function parseViewport(value: string | undefined): { width: number; height: number } {
  if (!value) return { width: 1280, height: 800 };
  const match = /^(\d+)x(\d+)$/i.exec(value.trim());
  if (!match) throw new Error(`--viewport must be written as WIDTHxHEIGHT (got ${value})`);
  const width = Number(match[1]);
  const height = Number(match[2]);
  if (width < 1 || height < 1) {
    throw new Error(`--viewport width and height must be positive (got ${value})`);
  }
  return { width, height };
}

function positiveIntegerFlag(value: number | undefined, fallback: number, label: string): number {
  if (value === undefined) return fallback;
  if (!Number.isInteger(value) || value < 1) {
    throw new Error(`${label} must be a positive integer (got ${value})`);
  }
  return value;
}

export async function main(argv: string[]): Promise<number> {
  const parsed = parseCli(argv, SPEC);
  const flags = parsed.flags;
  const command = parsed.command;
  if (!command || flags.help === true) {
    console.log(USAGE);
    return 0;
  }

  if (command === 'rules') {
    for (const rule of RULES) console.log(`${rule.id.padEnd(18)} ${rule.description}`);
    return 0;
  }

  if (command !== 'audit') {
    throw new Error(`Unknown command ${command}. Run a11ycheck --help for usage.`);
  }

  const url = parsed.positional[0];
  if (!url) throw new Error('audit needs a URL, for example: a11ycheck audit https://example.com');
  let parsedUrl: URL;
  try {
    parsedUrl = new URL(url);
  } catch {
    throw new Error(`Not a valid URL: ${url}`);
  }
  if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
    throw new Error(`Only http and https URLs can be audited (got ${parsedUrl.protocol})`);
  }

  const maxPages = positiveIntegerFlag(numberFlag(flags, 'max-pages'), 25, '--max-pages');
  const timeoutMs = positiveIntegerFlag(numberFlag(flags, 'timeout'), 15000, '--timeout');
  const ignoreRules = listFlag(flags, 'ignore-rule');
  const knownRules = new Set(RULES.map((rule) => rule.id));
  const unknownRules = ignoreRules.filter((id) => !knownRules.has(id));
  if (unknownRules.length > 0) {
    throw new Error(`Unknown rule id${unknownRules.length > 1 ? 's' : ''} for --ignore-rule: ${unknownRules.join(', ')}`);
  }

  const audit = await auditSite({
    startUrl: parsedUrl.href,
    maxPages,
    viewport: parseViewport(stringFlag(flags, 'viewport')),
    timeoutMs,
    ...(ignoreRules.length > 0 ? { ignoreRules } : {}),
  });

  if (audit.pages.length === 0) {
    throw new Error(`No HTML pages could be audited from ${parsedUrl.href}`);
  }

  const baselineFile = stringFlag(flags, 'baseline') ?? '.a11ycheck/baseline.json';
  const resolvedBaseline = resolve(process.cwd(), baselineFile);
  let baselineNote: string;
  let diff: BaselineDiff;

  if (flags['update-baseline'] === true) {
    const baseline = buildBaseline(audit);
    await saveBaseline(resolvedBaseline, baseline);
    baselineNote = `written to ${baselineFile}`;
    diff = { newViolations: [], existing: flattenAudit(audit), fixed: [] };
  } else {
    const baseline = await loadBaseline(resolvedBaseline);
    diff = diffBaseline(baseline, flattenAudit(audit));
    baselineNote = baseline
      ? `compared with the baseline created ${baseline.createdAt}`
      : `no baseline at ${baselineFile} (pass --update-baseline to create one)`;
  }

  const reportInput = { startUrl: parsedUrl.href, pages: audit.pages, diff, baselineNote };
  console.log(formatText(reportInput));

  const reportFile = stringFlag(flags, 'report');
  if (reportFile) {
    await writeFile(resolve(process.cwd(), reportFile), formatMarkdown(reportInput), 'utf8');
    console.log(`report written to ${reportFile}`);
  }
  const htmlFile = stringFlag(flags, 'html');
  if (htmlFile) {
    await writeFile(resolve(process.cwd(), htmlFile), formatHtml(reportInput), 'utf8');
    console.log(`HTML report written to ${htmlFile}`);
  }
  const jsonFile = stringFlag(flags, 'json');
  if (jsonFile) {
    await writeFile(resolve(process.cwd(), jsonFile), `${JSON.stringify({ ...audit, diff }, null, 2)}\n`, 'utf8');
  }

  const failOn = stringFlag(flags, 'fail-on') ?? 'new';
  if (failOn !== 'new' && failOn !== 'any') {
    throw new Error(`--fail-on must be "new" or "any" (got ${failOn})`);
  }
  const failing = failOn === 'any' ? diff.existing.length + diff.newViolations.length : diff.newViolations.length;
  return failing > 0 ? 1 : 0;
}

main(process.argv.slice(2))
  .then((code) => {
    process.exitCode = code;
  })
  .catch((error: unknown) => {
    console.error(`a11ycheck: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 2;
  });
