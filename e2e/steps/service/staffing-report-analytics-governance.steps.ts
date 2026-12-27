import { randomUUID } from 'node:crypto';
import { expect } from '@playwright/test';
import type { ExecutionContext } from '@wyatt/kernel';
import type { WorkforceScenario } from '../../support/workforce-scenario';
import { Given, When, Then } from '../../support/fixtures';
import { accounts, aggregatePresentations, aggregateReportId, aggregateReports, reportAccounts, type Accounts } from './staffing-report-step-helpers';

const sourceDisputes = new WeakMap<WorkforceScenario, {
  profileId: string;
  requestId: string;
}>();
const disputeReviews = new WeakMap<WorkforceScenario, Awaited<ReturnType<Accounts['workforce']['reviewOccupationSourceDisputes']>>>();

function sourceDispute(scenario: WorkforceScenario) {
  const dispute = sourceDisputes.get(scenario);
  if (!dispute) throw new Error('Expected an occupation correction request');
  return dispute;
}

Given('a worker disputes information that feeds a workforce report', async ({ workforceScenario }) => {
  const fixture = await workforceScenario.prepareStaffingReportAccounts();
  const { workforce, employee, administrator } = fixture;
  const profileId = workforceScenario.employeeProfileId;
  if (!profileId) throw new Error('Expected a linked employee profile');
  const analyst = {
    ...administrator, principal: { ...administrator.principal, permissions: ['workforce.staffing_report.prepare'] },
  };
  const unrelated = await workforce.submitEmployeeProfileCorrectionRequest(employee, { field: 'jobTitle', proposedValue: 'Team Lead' });
  expect(unrelated).toMatchObject({ ok: true, value: { status: 'pending' } });
  const before = await workforce.prepareOccupationStaffingReport(analyst, {});
  expect(before).toMatchObject({ ok: true, value: { source: 'employee_profiles' } });
  if (before.ok) expect(before.value.dataQuality).toBeUndefined();

  const request = await workforce.submitEmployeeProfileCorrectionRequest(employee, workforceScenario.employeeCorrectionRequestDetails);
  if (!request.ok) throw new Error('Expected the worker’s occupation dispute to be submitted');
  accounts.set(workforceScenario, { ...fixture, analyst });
  sourceDisputes.set(workforceScenario, { profileId, requestId: request.value.requestId });
});

When('the people operations owner reviews the dispute', async ({ workforceScenario }) => {
  const { workforce, administrator, employee } = reportAccounts(workforceScenario);
  const { profileId } = sourceDispute(workforceScenario);
  const owner = {
    ...administrator, principal: { ...administrator.principal, permissions: ['workforce.employee_profile.correct'] },
  };
  expect(await workforce.reviewOccupationSourceDisputes(employee, { profileId }))
    .toEqual({ ok: false, error: { code: 'forbidden' } });
  expect(await workforce.reviewOccupationSourceDisputes({
    ...owner, organizationId: randomUUID() as ExecutionContext['organizationId'],
  }, { profileId })).toMatchObject({ ok: true, value: { pendingRequestIds: [] } });
  disputeReviews.set(workforceScenario, await workforce.reviewOccupationSourceDisputes(owner, { profileId }));
});

Then('the owner identifies the responsible source-record owner', async ({ workforceScenario }) => {
  expect(disputeReviews.get(workforceScenario)).toEqual({
    ok: true, value: {
      source: 'employee_profiles',
      sourceRecordOwnerPermission: 'workforce.employee_profile.correct',
      pendingRequestIds: [sourceDispute(workforceScenario).requestId],
    },
  });
});

Then('affected reports are marked for refresh or review while the dispute remains unresolved', async ({ workforceScenario }) => {
  const { workforce, administrator, analyst } = reportAccounts(workforceScenario);
  expect(await workforce.prepareOccupationStaffingReport(analyst, {})).toEqual({
    ok: true, value: {
      period: { kind: 'snapshot', asOf: analyst.now },
      source: 'employee_profiles',
      measures: [{ occupation: workforceScenario.employeeProfileDetails.occupation, employeeProfileCount: 1 }],
      dataQuality: 'review_required_source_dispute',
    },
  });
  const otherOrganization = await workforce.prepareOccupationStaffingReport({
    ...analyst, organizationId: randomUUID() as ExecutionContext['organizationId'],
  }, {});
  expect(otherOrganization).toMatchObject({ ok: true, value: { measures: [] } });
  if (otherOrganization.ok) expect(otherOrganization.value.dataQuality).toBeUndefined();

  const owner = {
    ...administrator, principal: { ...administrator.principal, permissions: ['workforce.employee_profile.correct'] },
    now: new Date(administrator.now.getTime() + 1000),
  };
  expect(await workforce.decideEmployeeProfileCorrectionRequest(owner, {
    requestId: sourceDispute(workforceScenario).requestId,
    outcome: 'corrected',
    reason: 'The source-record owner verified the worker’s occupation.',
  })).toMatchObject({ ok: true, value: { outcome: 'corrected' } });

  const refreshed = await workforce.prepareOccupationStaffingReport({ ...analyst, now: owner.now }, {});
  expect(refreshed).toMatchObject({
    ok: true, value: { measures: [
      { occupation: workforceScenario.employeeCorrectionRequestDetails.proposedValue, employeeProfileCount: 1 },
    ] },
  });
  if (refreshed.ok) expect(refreshed.value.dataQuality).toBeUndefined();
});

type AnalyticsRetentionRule = Parameters<Accounts['workforce']['registerAnalyticsRetention']>[1];
const analyticsRetentionRules = new WeakMap<WorkforceScenario, AnalyticsRetentionRule>();

function analyticsRetentionRule(scenario: WorkforceScenario) {
  const rule = analyticsRetentionRules.get(scenario);
  if (!rule) throw new Error('Expected a registered analytics retention rule');
  return rule;
}

Given('a workforce analytics dataset has a defined purpose, with a retention rule', async ({ workforceScenario }) => {
  const fixture = await workforceScenario.prepareStaffingReportAccounts();
  const { workforce, administrator, employee } = fixture;
  const analyst = {
    ...administrator, principal: { ...administrator.principal, permissions: ['workforce.analytics_retention.review'] },
  };
  const rule = {
    datasetId: randomUUID(), purpose: 'Annual aggregate workforce planning',
    policyReference: 'Workforce analytics retention policy section 4',
    ownerPrincipalId: analyst.principal.id,
    retentionEndsOn: new Date(analyst.now.getTime() + 86_400_000).toISOString().slice(0, 10),
  };
  const registrar = {
    ...employee, principal: { ...employee.principal, permissions: ['workforce.analytics_retention.register'] },
  };
  expect(await workforce.registerAnalyticsRetention(registrar, rule)).toEqual({ ok: true, value: true });
  expect(await workforce.getAnalyticsRetentionReview(analyst, { datasetId: rule.datasetId })).toMatchObject({
    ok: true, value: { ...rule, status: 'not_due', lastDecision: null },
  });
  accounts.set(workforceScenario, { ...fixture, analyst });
  analyticsRetentionRules.set(workforceScenario, rule);
});

When('the dataset reaches the end of its approved retention period', async ({ workforceScenario }) => {
  const fixture = reportAccounts(workforceScenario);
  const rule = analyticsRetentionRule(workforceScenario);
  const analyst = { ...fixture.analyst, now: new Date(rule.retentionEndsOn) };
  accounts.set(workforceScenario, { ...fixture, analyst });
  expect(await fixture.workforce.getAnalyticsRetentionReview(analyst, { datasetId: rule.datasetId })).toEqual({
    ok: true, value: { ...rule, status: 'review_required', reviewOn: rule.retentionEndsOn, lastDecision: null },
  });
});

Then('the responsible owner reviews deletion or continued retention under the applicable legal basis, with safeguards', async ({ workforceScenario }) => {
  const { workforce, analyst, employee } = reportAccounts(workforceScenario);
  const rule = analyticsRetentionRule(workforceScenario);
  const review = {
    datasetId: rule.datasetId, reviewOn: rule.retentionEndsOn, outcome: 'refer_for_deletion',
    legalBasis: 'Approved retention schedule and completed preservation check',
    safeguards: 'Verify authorization before deleting the stored extract.',
  } as const;
  expect(await workforce.recordAnalyticsRetentionDecision(employee, review)).toEqual({ ok: false, error: { code: 'forbidden' } });
  expect(await workforce.recordAnalyticsRetentionDecision({
    ...analyst, principal: { ...analyst.principal, id: employee.principal.id },
  }, review)).toEqual({ ok: false, error: { code: 'not_found' } });
  expect(await workforce.recordAnalyticsRetentionDecision({
    ...analyst, organizationId: randomUUID() as ExecutionContext['organizationId'],
  }, review)).toEqual({ ok: false, error: { code: 'not_found' } });
  expect(await workforce.recordAnalyticsRetentionDecision(analyst, { ...review, safeguards: '' }))
    .toEqual({ ok: false, error: { code: 'invalid_input' } });
});

Then('any approved exception has a documented reason alongside its review date', async ({ workforceScenario }) => {
  const { workforce, analyst } = reportAccounts(workforceScenario);
  const rule = analyticsRetentionRule(workforceScenario);
  const exception = {
    datasetId: rule.datasetId, reviewOn: rule.retentionEndsOn, outcome: 'retain_exception',
    legalBasis: 'Documented preservation requirement for an open audit',
    safeguards: 'Restrict the extract to the audit team and log access.',
    exceptionReason: 'The approved audit remains open.',
    nextReviewOn: new Date(analyst.now.getTime() + 7 * 86_400_000).toISOString().slice(0, 10),
  } as const;
  expect(await workforce.recordAnalyticsRetentionDecision(analyst, { ...exception, exceptionReason: '' }))
    .toEqual({ ok: false, error: { code: 'invalid_input' } });
  expect(await workforce.recordAnalyticsRetentionDecision(analyst, { ...exception, nextReviewOn: rule.retentionEndsOn }))
    .toEqual({ ok: false, error: { code: 'invalid_input' } });
  const decision = {
    ok: true, value: {
      ...rule, reviewOn: exception.nextReviewOn, status: 'not_due',
      lastDecision: { ...exception, reviewedBy: analyst.principal.id, reviewedAt: analyst.now },
    },
  };
  expect(await workforce.recordAnalyticsRetentionDecision(analyst, exception)).toEqual(decision);
  expect(await workforce.getAnalyticsRetentionReview(analyst, { datasetId: rule.datasetId })).toEqual(decision);
  expect(await workforce.recordAnalyticsRetentionDecision(analyst, exception)).toEqual({ ok: false, error: { code: 'conflict' } });

  const nextReview = { ...analyst, now: new Date(exception.nextReviewOn) };
  expect(await workforce.getAnalyticsRetentionReview(nextReview, { datasetId: rule.datasetId }))
    .toMatchObject({ ok: true, value: { reviewOn: exception.nextReviewOn, status: 'review_required' } });
  const referral = {
    datasetId: rule.datasetId, reviewOn: exception.nextReviewOn, outcome: 'refer_for_deletion',
    legalBasis: 'Approved retention schedule after the preservation requirement ended',
    safeguards: 'Obtain deletion authorization and retain the disposition record.',
  } as const;
  expect(await workforce.recordAnalyticsRetentionDecision(nextReview, referral)).toMatchObject({
    ok: true, value: { status: 'referred_for_deletion', lastDecision: referral },
  });
});

const automatedDecisionContext = {
  source: 'automated_score',
  scope: 'Proposed automatic selection for a consequential employment action',
  limitations: 'The model score alone would determine the proposed action.',
  solelyAutomatedSignificantEffects: true,
} as const;

const conditionalAssessment = {
  jurisdiction: 'Applicable EU member-state jurisdiction',
  legalAssessmentReference: 'Counsel assessment of proposed use under GDPR Article 22',
  restriction: 'conditional',
  safeguards: {
    humanReview: 'An authorized specialist can reconsider and reverse the proposed outcome.',
    opportunityToExpressView: 'The affected person can submit their account to the specialist.',
    contestRoute: 'The affected person can contest the outcome through the review case channel.',
  },
} as const;

Given('a proposed workforce decision may be made solely by automated processing, with significant effects on a person', async ({ workforceScenario }) => {
  const fixture = await workforceScenario.prepareStaffingReportAccounts();
  const { workforce, employee } = fixture;
  const analyst = {
    ...employee, principal: { ...employee.principal, permissions: ['workforce.aggregate_trend.present'] },
  };
  const reportId = randomUUID();
  expect(await workforce.presentAggregateTrend(analyst, {
    reportId, proposalReference: 'Proposed solely automated workforce decision',
    decisionReview: automatedDecisionContext,
  })).toMatchObject({
    ok: true, value: {
      use: 'group_decision_support',
      solelyAutomatedReview: { status: 'assessment_required', assessment: null },
    },
  });
  accounts.set(workforceScenario, { ...fixture, analyst });
  aggregateReports.set(workforceScenario, reportId);
});

When('the decision owner assesses the proposed use', async ({ workforceScenario }) => {
  const { workforce, analyst, administrator } = reportAccounts(workforceScenario);
  const reportId = aggregateReportId(workforceScenario);
  const assessment = { reportId, ...conditionalAssessment };
  const owner = {
    ...administrator, principal: {
      ...administrator.principal, permissions: ['workforce.aggregate_trend.review.legal', 'workforce.aggregate_trend.review.human'],
    },
  };
  expect(await workforce.recordSolelyAutomatedDecisionAssessment(analyst, assessment))
    .toEqual({ ok: false, error: { code: 'forbidden' } });
  expect(await workforce.recordSolelyAutomatedDecisionAssessment({
    ...owner, principal: { ...owner.principal, id: analyst.principal.id },
  }, assessment)).toEqual({ ok: false, error: { code: 'conflict' } });
  expect(await workforce.recordSolelyAutomatedDecisionAssessment({
    ...owner, organizationId: randomUUID() as ExecutionContext['organizationId'],
  }, assessment)).toEqual({ ok: false, error: { code: 'conflict' } });
  expect(await workforce.recordSolelyAutomatedDecisionAssessment(owner, {
    ...assessment, safeguards: { ...assessment.safeguards, contestRoute: '' },
  })).toEqual({ ok: false, error: { code: 'invalid_input' } });
  expect(await workforce.recordSolelyAutomatedDecisionAssessment(owner, assessment)).toEqual({ ok: true, value: true });
  expect(await workforce.recordAggregateActionReview(owner, {
    reportId, kind: 'human', reviewReference: 'An independent human review is still needed',
  })).toEqual({ ok: false, error: { code: 'conflict' } });
  aggregatePresentations.set(workforceScenario, await workforce.presentAggregateTrend(analyst, { reportId }));
});

Then('the owner identifies whether local law restricts the decision', async ({ workforceScenario }) => {
  const { workforce, analyst, administrator } = reportAccounts(workforceScenario);
  expect(aggregatePresentations.get(workforceScenario)).toMatchObject({
    ok: true, value: { solelyAutomatedReview: { assessment: {
      jurisdiction: conditionalAssessment.jurisdiction, restriction: 'conditional',
      legalAssessmentReference: conditionalAssessment.legalAssessmentReference,
      assessedBy: administrator.principal.id,
    } } },
  });
  const reportId = randomUUID();
  expect(await workforce.presentAggregateTrend(analyst, {
    reportId, proposalReference: 'Proposal with unresolved local-law assessment', decisionReview: automatedDecisionContext,
  })).toMatchObject({ ok: true });
  expect(await workforce.recordSolelyAutomatedDecisionAssessment({
    ...administrator, principal: { ...administrator.principal, permissions: ['workforce.aggregate_trend.review.legal'] },
  }, {
    reportId, jurisdiction: conditionalAssessment.jurisdiction,
    legalAssessmentReference: 'Legal restriction undetermined pending counsel review', restriction: 'unresolved',
  })).toEqual({ ok: true, value: true });
  expect(await workforce.presentAggregateTrend(analyst, { reportId })).toMatchObject({
    ok: true, value: { solelyAutomatedReview: { status: 'use_blocked' } },
  });
});

Then('any required human review, opportunity to express a view, contest route are specified before use', async ({ workforceScenario }) => {
  expect(aggregatePresentations.get(workforceScenario)).toMatchObject({
    ok: true, value: {
      use: 'group_decision_support',
      individualAction: { humanReviewReference: null },
      solelyAutomatedReview: {
        status: 'safeguards_documented',
        assessment: { safeguards: conditionalAssessment.safeguards },
      },
    },
  });
});
