import { readFileSync } from 'node:fs';

export const workforceMigrationBatch2 = [
  {
    version: '0029-workforce-benefit-eligibility-reviews',
    sql: readFileSync(new URL('../migrations/0029-workforce-benefit-eligibility-reviews.sql', import.meta.url), 'utf8'),
  },
  {
    version: '0030-workforce-enrollment-deadline-notices',
    sql: readFileSync(new URL('../migrations/0030-workforce-enrollment-deadline-notices.sql', import.meta.url), 'utf8'),
  },
  {
    version: '0031-workforce-benefit-election-disputes',
    sql: readFileSync(new URL('../migrations/0031-workforce-benefit-election-disputes.sql', import.meta.url), 'utf8'),
  },
  {
    version: '0032-workforce-employee-agreement-progress',
    sql: readFileSync(new URL('../migrations/0032-workforce-employee-agreement-progress.sql', import.meta.url), 'utf8'),
  },
  {
    version: '0033-workforce-employee-agreement-corrections',
    sql: readFileSync(new URL('../migrations/0033-workforce-employee-agreement-corrections.sql', import.meta.url), 'utf8'),
  },
  {
    version: '0034-workforce-agreement-renewal',
    sql: readFileSync(new URL('../migrations/0034-workforce-agreement-renewal.sql', import.meta.url), 'utf8'),
  },
  {
    version: '0035-workforce-agreement-termination-proposals',
    sql: readFileSync(new URL('../migrations/0035-workforce-agreement-termination-proposals.sql', import.meta.url), 'utf8'),
  },
  {
    version: '0036-workforce-agreement-documents',
    sql: readFileSync(new URL('../migrations/0036-workforce-agreement-documents.sql', import.meta.url), 'utf8'),
  },
  {
    version: '0037-workforce-agreement-retention-schedules',
    sql: readFileSync(new URL('../migrations/0037-workforce-agreement-retention-schedules.sql', import.meta.url), 'utf8'),
  },
  {
    version: '0038-workforce-contractor-agreement-drafts',
    sql: readFileSync(new URL('../migrations/0038-workforce-contractor-agreement-drafts.sql', import.meta.url), 'utf8'),
  },
  {
    version: '0039-workforce-contractor-agreement-publications',
    sql: readFileSync(new URL('../migrations/0039-workforce-contractor-agreement-publications.sql', import.meta.url), 'utf8'),
  },
  {
    version: '0040-workforce-contractor-agreement-amendments',
    sql: readFileSync(new URL('../migrations/0040-workforce-contractor-agreement-amendments.sql', import.meta.url), 'utf8'),
  },
  {
    version: '0041-workforce-contractor-amendment-publications',
    sql: readFileSync(new URL('../migrations/0041-workforce-contractor-amendment-publications.sql', import.meta.url), 'utf8'),
  },
  {
    version: '0042-workforce-contractor-renewal-publications',
    sql: readFileSync(new URL('../migrations/0042-workforce-contractor-renewal-publications.sql', import.meta.url), 'utf8'),
  },
  {
    version: '0043-workforce-contractor-termination-notices',
    sql: readFileSync(new URL('../migrations/0043-workforce-contractor-termination-notices.sql', import.meta.url), 'utf8'),
  },
  {
    version: '0044-workforce-employee-agreement-drafts',
    sql: readFileSync(new URL('../migrations/0044-workforce-employee-agreement-drafts.sql', import.meta.url), 'utf8'),
  },
  {
    version: '0045-workforce-employee-agreement-publications',
    sql: readFileSync(new URL('../migrations/0045-workforce-employee-agreement-publications.sql', import.meta.url), 'utf8'),
  },
  {
    version: '0046-workforce-employee-agreement-signature-requests',
    sql: readFileSync(new URL('../migrations/0046-workforce-employee-agreement-signature-requests.sql', import.meta.url), 'utf8'),
  },
  {
    version: '0047-workforce-employee-agreement-responses',
    sql: readFileSync(new URL('../migrations/0047-workforce-employee-agreement-responses.sql', import.meta.url), 'utf8'),
  },
  {
    version: '0048-workforce-employee-agreement-declines',
    sql: readFileSync(new URL('../migrations/0048-workforce-employee-agreement-declines.sql', import.meta.url), 'utf8'),
  },
  {
    version: '0049-workforce-employee-agreement-signature-failures',
    sql: readFileSync(new URL('../migrations/0049-workforce-employee-agreement-signature-failures.sql', import.meta.url), 'utf8'),
  },
  {
    version: '0050-workforce-employee-agreement-response-deadlines',
    sql: readFileSync(new URL('../migrations/0050-workforce-employee-agreement-response-deadlines.sql', import.meta.url), 'utf8'),
  },
  {
    version: '0051-workforce-employee-agreement-amendments',
    sql: readFileSync(new URL('../migrations/0051-workforce-employee-agreement-amendments.sql', import.meta.url), 'utf8'),
  },
  {
    version: '0052-workforce-employee-manager-concerns',
    sql: readFileSync(new URL('../migrations/0052-workforce-employee-manager-concerns.sql', import.meta.url), 'utf8'),
  },
  {
    version: '0053-workforce-employee-grievances',
    sql: readFileSync(new URL('../migrations/0053-workforce-employee-grievances.sql', import.meta.url), 'utf8'),
  },
  {
    version: '0054-workforce-employee-manager-concern-evidence',
    sql: readFileSync(new URL('../migrations/0054-workforce-employee-manager-concern-evidence.sql', import.meta.url), 'utf8'),
  },
  {
    version: '0055-workforce-employee-retaliation-reports',
    sql: readFileSync(new URL('../migrations/0055-workforce-employee-retaliation-reports.sql', import.meta.url), 'utf8'),
  },
  {
    version: '0056-workforce-grievance-meeting-companions',
    sql: readFileSync(new URL('../migrations/0056-workforce-grievance-meeting-companions.sql', import.meta.url), 'utf8'),
  },
] as const;
