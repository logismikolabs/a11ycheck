export {
  buildBaseline,
  countByRule,
  diffBaseline,
  flattenAudit,
  loadBaseline,
  saveBaseline,
  violationKey,
} from './baseline.js';
export type { Baseline, BaselineDiff, BaselineViolation, PageResult } from './baseline.js';
export { auditSite } from './crawl.js';
export type { AuditOptions, AuditResult } from './crawl.js';
export { normalizePageUrl, sameOriginLinks } from './links.js';
export { pageAudit, RULES } from './page-audit.js';
export type { RawViolation, RuleInfo } from './page-audit.js';
export { formatMarkdown, formatText, violationsByPage } from './report.js';
export type { AuditReportInput } from './report.js';
