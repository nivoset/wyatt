import { readFileSync } from 'node:fs';

export const workforceMigrationBatch3 = [
  {
    version: '0057-workforce-accessible-concern-intake',
    sql: readFileSync(new URL('../migrations/0057-workforce-accessible-concern-intake.sql', import.meta.url), 'utf8'),
  },
  {
    version: '0058-workforce-manager-routed-concerns',
    sql: readFileSync(new URL('../migrations/0058-workforce-manager-routed-concerns.sql', import.meta.url), 'utf8'),
  },
  {
    version: '0059-workforce-urgent-safety-escalation',
    sql: readFileSync(new URL('../migrations/0059-workforce-urgent-safety-escalation.sql', import.meta.url), 'utf8'),
  },
  {
    version: '0060-workforce-concern-confidentiality-notice',
    sql: readFileSync(new URL('../migrations/0060-workforce-concern-confidentiality-notice.sql', import.meta.url), 'utf8'),
  },
  {
    version: '0061-workforce-employee-concern-acknowledgements',
    sql: readFileSync(new URL('../migrations/0061-workforce-employee-concern-acknowledgements.sql', import.meta.url), 'utf8'),
  },
  {
    version: '0062-workforce-employee-concern-conflicts',
    sql: readFileSync(new URL('../migrations/0062-workforce-employee-concern-conflicts.sql', import.meta.url), 'utf8'),
  },
  {
    version: '0063-workforce-employee-concern-assessments',
    sql: readFileSync(new URL('../migrations/0063-workforce-employee-concern-assessments.sql', import.meta.url), 'utf8'),
  },
  {
    version: '0064-workforce-case-safety-escalation',
    sql: readFileSync(new URL('../migrations/0064-workforce-case-safety-escalation.sql', import.meta.url), 'utf8'),
  },
  {
    version: '0065-workforce-investigation-updates',
    sql: readFileSync(new URL('../migrations/0065-workforce-investigation-updates.sql', import.meta.url), 'utf8'),
  },
  {
    version: '0066-workforce-grievance-outcomes',
    sql: readFileSync(new URL('../migrations/0066-workforce-grievance-outcomes.sql', import.meta.url), 'utf8'),
  },
  {
    version: '0067-workforce-grievance-appeals',
    sql: readFileSync(new URL('../migrations/0067-workforce-grievance-appeals.sql', import.meta.url), 'utf8'),
  },
  {
    version: '0068-workforce-employee-concern-charge-holds',
    sql: readFileSync(new URL('../migrations/0068-workforce-employee-concern-charge-holds.sql', import.meta.url), 'utf8'),
  },
  {
    version: '0069-workforce-cross-border-work-reviews',
    sql: readFileSync(new URL('../migrations/0069-workforce-cross-border-work-reviews.sql', import.meta.url), 'utf8'),
  },
  {
    version: '0070-workforce-cross-border-reassessments',
    sql: readFileSync(new URL('../migrations/0070-workforce-cross-border-reassessments.sql', import.meta.url), 'utf8'),
  },
  {
    version: '0071-workforce-local-review-handoffs',
    sql: readFileSync(new URL('../migrations/0071-workforce-local-review-handoffs.sql', import.meta.url), 'utf8'),
  },
  {
    version: '0072-workforce-worker-mobility-requests',
    sql: readFileSync(new URL('../migrations/0072-workforce-worker-mobility-requests.sql', import.meta.url), 'utf8'),
  },
  {
    version: '0073-workforce-worker-mobility-followups',
    sql: readFileSync(new URL('../migrations/0073-workforce-worker-mobility-followups.sql', import.meta.url), 'utf8'),
  },
  {
    version: '0074-contractor-detail-requests',
    sql: readFileSync(new URL('../migrations/0074-contractor-detail-requests.sql', import.meta.url), 'utf8'),
  },
  {
    version: '0075-contractor-engagement-evidence',
    sql: readFileSync(new URL('../migrations/0075-contractor-engagement-evidence.sql', import.meta.url), 'utf8'),
  },
  {
    version: '0076-contractor-detail-purpose-questions',
    sql: readFileSync(new URL('../migrations/0076-contractor-detail-purpose-questions.sql', import.meta.url), 'utf8'),
  },
  {
    version: '0077-contractor-evidence-corrections',
    sql: readFileSync(new URL('../migrations/0077-contractor-evidence-corrections.sql', import.meta.url), 'utf8'),
  },
  {
    version: '0078-turnover-definition-disputes',
    sql: readFileSync(new URL('../migrations/0078-turnover-definition-disputes.sql', import.meta.url), 'utf8'),
  },
  {
    version: '0079-aggregate-action-reviews',
    sql: readFileSync(new URL('../migrations/0079-aggregate-action-reviews.sql', import.meta.url), 'utf8'),
  },
  {
    version: '0080-aggregate-decision-review-context',
    sql: readFileSync(new URL('../migrations/0080-aggregate-decision-review-context.sql', import.meta.url), 'utf8'),
  },
  {
    version: '0081-workforce-report-access',
    sql: readFileSync(new URL('../migrations/0081-workforce-report-access.sql', import.meta.url), 'utf8'),
  },
  {
    version: '0082-workforce-analytics-retention',
    sql: readFileSync(new URL('../migrations/0082-workforce-analytics-retention.sql', import.meta.url), 'utf8'),
  },
  {
    version: '0083-solely-automated-decision-assessment',
    sql: readFileSync(new URL('../migrations/0083-solely-automated-decision-assessment.sql', import.meta.url), 'utf8'),
  },
  {
    version: '0084-workforce-profile-display-name',
    sql: readFileSync(new URL('../migrations/0084-workforce-profile-display-name.sql', import.meta.url), 'utf8'),
  },
] as const;
