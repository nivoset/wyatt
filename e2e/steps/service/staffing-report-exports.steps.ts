import { randomUUID } from 'node:crypto';
import { expect } from '@playwright/test';
import type { ExecutionContext } from '@wyatt/kernel';
import type { WorkforceScenario } from '../../support/workforce-scenario';
import { Given, When, Then } from '../../support/fixtures';

type Accounts = Awaited<ReturnType<WorkforceScenario['prepareStaffingReportAccounts']>>;

type TurnoverInput = Parameters<Accounts['workforce']['prepareTurnoverDefinitionDispute']>[1];
const disputes = new WeakMap<WorkforceScenario, { input: TurnoverInput; owner: ExecutionContext }>();
const disputeDrafts = new WeakMap<WorkforceScenario, Awaited<ReturnType<Accounts['workforce']['prepareTurnoverDefinitionDispute']>>>();

function disputeFor(scenario: WorkforceScenario) {
  const dispute = disputes.get(scenario);
  if (!dispute) throw new Error('Expected conflicting turnover definitions');
  return dispute;
}

Given('two report users use different documented definitions for workforce turnover', async ({ workforceScenario }) => {
  const fixture = await workforceScenario.prepareStaffingReportAccounts();
  const { administrator } = fixture;
  const analyst = {
    ...administrator, principal: { ...administrator.principal, permissions: ['workforce.turnover_report.prepare'] },
  };
  const owner = {
    ...administrator, principal: {
      ...administrator.principal, id: randomUUID() as ExecutionContext['principal']['id'], permissions: ['workforce.turnover_definition.review'],
    },
  };
  accounts.set(workforceScenario, { ...fixture, analyst });
  disputes.set(workforceScenario, {
    owner, input: {
      reportId: randomUUID(), periodStart: '2026-01-01', periodEnd: '2026-03-31', ownerPrincipalId: owner.principal.id,
      selectedDefinition: 'Workforce handbook v2 counts voluntary departures divided by opening employee headcount.',
      alternateDefinition: 'Quarterly operations notes count all departures divided by average employee headcount.',
    },
  });
});

When('the analyst prepares a turnover report', async ({ workforceScenario }) => {
  const { workforce, analyst, employee } = reportAccounts(workforceScenario);
  const { input } = disputeFor(workforceScenario);
  expect(await workforce.prepareTurnoverDefinitionDispute(employee, input)).toEqual({ ok: false, error: { code: 'forbidden' } });
  const result = await workforce.prepareTurnoverDefinitionDispute(analyst, input);
  expect(await workforce.prepareTurnoverDefinitionDispute(analyst, input)).toEqual(result);
  expect(await workforce.prepareTurnoverDefinitionDispute(analyst, { ...input, selectedDefinition: 'A different definition' }))
    .toEqual({ ok: false, error: { code: 'conflict' } });
  disputeDrafts.set(workforceScenario, result);
});

Then('the report states the selected definition for the reporting period', async ({ workforceScenario }) => {
  const { input } = disputeFor(workforceScenario);
  expect(disputeDrafts.get(workforceScenario)).toEqual({
    ok: true, value: { ...input, comparison: 'withheld_pending_owner_review' },
  });
});

Then('the analyst flags the definition dispute for owner review rather than presenting the figures as directly comparable', async ({ workforceScenario }) => {
  const { workforce, analyst } = reportAccounts(workforceScenario);
  const { owner, input } = disputeFor(workforceScenario);
  expect(await workforce.listAssignedTurnoverDefinitionDisputes(analyst, {})).toEqual({ ok: false, error: { code: 'forbidden' } });
  expect(await workforce.listAssignedTurnoverDefinitionDisputes(owner, {})).toEqual({
    ok: true, value: [{ ...input, comparison: 'withheld_pending_owner_review' }],
  });
  expect(await workforce.listAssignedTurnoverDefinitionDisputes({
    ...owner, organizationId: randomUUID() as ExecutionContext['organizationId'],
  }, {})).toEqual({ ok: true, value: [] });
});

const workforceExportInput = {
  audience: 'workforce_planning' as const,
  groups: [
    { department: 'Operations', group: 'Dispatch', employeeCount: 8, internalBudgetMinor: 100000 },
    { department: 'Operations', group: 'Field services', employeeCount: 3 },
    { department: 'Facilities', group: 'Maintenance', employeeCount: 4 },
  ],
};
const exportDrafts = new WeakMap<WorkforceScenario, Awaited<ReturnType<Accounts['workforce']['prepareWorkforceReportExport']>>>();

Given('an analyst can export a workforce report that contains detailed groups', async ({ workforceScenario }) => {
  const fixture = await workforceScenario.prepareStaffingReportAccounts();
  const { administrator } = fixture;
  const analyst = {
    ...administrator, principal: { ...administrator.principal, permissions: ['workforce.report.export.planning'] },
  };
  accounts.set(workforceScenario, { ...fixture, analyst });
});

When('the analyst prepares an export for a named audience', async ({ workforceScenario }) => {
  const { workforce, analyst, employee } = reportAccounts(workforceScenario);
  expect(await workforce.prepareWorkforceReportExport(employee, workforceExportInput))
    .toEqual({ ok: false, error: { code: 'forbidden' } });
  exportDrafts.set(workforceScenario, await workforce.prepareWorkforceReportExport(analyst, workforceExportInput));
});

Then('the export contains only the fields required for that audience, with suitable detail', async ({ workforceScenario }) => {
  expect(exportDrafts.get(workforceScenario)).toMatchObject({
    ok: true, value: { audience: 'workforce_planning', rows: [{ department: 'Operations', employeeCount: 11 }], total: null },
  });
  const result = exportDrafts.get(workforceScenario);
  if (!result?.ok) throw new Error('Expected a workforce planning export draft');
  expect(result.value.rows).toEqual([{ department: 'Operations', employeeCount: 11 }]);
});

Then('any disclosure controls applied to the export are visible to the analyst', async ({ workforceScenario }) => {
  expect(exportDrafts.get(workforceScenario)).toMatchObject({
    ok: true, value: {
      status: 'requires_disclosure_review', minimumGroupSize: 5,
      controls: ['department_level_only', 'small_departments_suppressed', 'total_withheld'],
    },
  });
});

const identifiableExportDenials = new WeakMap<WorkforceScenario, Awaited<ReturnType<Accounts['workforce']['prepareWorkforceReportExport']>>>();

Given('an analyst lacks permission to export an identifiable workforce report', async ({ workforceScenario }) => {
  const fixture = await workforceScenario.prepareStaffingReportAccounts();
  const { workforce, administrator } = fixture;
  const analyst = {
    ...administrator, principal: { ...administrator.principal, permissions: ['workforce.report.export.planning'] },
  };
  expect(await workforce.prepareWorkforceReportExport(analyst, workforceExportInput)).toMatchObject({ ok: true });
  accounts.set(workforceScenario, { ...fixture, analyst });
});

When('the analyst requests that export', async ({ workforceScenario }) => {
  const { workforce, analyst } = reportAccounts(workforceScenario);
  const request = { audience: 'workforce_planning' as const, detail: 'identifiable' as const, reportId: randomUUID() };
  identifiableExportDenials.set(workforceScenario, await workforce.prepareWorkforceReportExport(analyst, request));
});

Then('the export is denied', async ({ workforceScenario }) => {
  expect(identifiableExportDenials.get(workforceScenario)).toMatchObject({ ok: false, error: { code: 'forbidden' } });
});

Then('no report data appears in the denial notice', async ({ workforceScenario }) => {
  expect(identifiableExportDenials.get(workforceScenario)).toEqual({ ok: false, error: { code: 'forbidden' } });
  const { workforce, analyst } = reportAccounts(workforceScenario);
  expect(await workforce.prepareWorkforceReportExport(analyst, {
    audience: 'workforce_planning', detail: 'identifiable', reportId: 'invalid identifier',
  })).toEqual({ ok: false, error: { code: 'forbidden' } });
});

const aggregateReports = new WeakMap<WorkforceScenario, string>();
const aggregatePresentations = new WeakMap<WorkforceScenario, Awaited<ReturnType<Accounts['workforce']['presentAggregateTrend']>>>();

function aggregateReportId(scenario: WorkforceScenario) {
  const id = aggregateReports.get(scenario);
  if (!id) throw new Error('Expected an aggregate workforce report');
  return id;
}

Given('a workforce report shows a group-level pattern but does not assess an individual worker', async ({ workforceScenario }) => {
  const fixture = await workforceScenario.prepareStaffingReportAccounts();
  const { administrator, workforce } = fixture;
  const analyst = {
    ...administrator,
    principal: { ...administrator.principal, permissions: ['workforce.staffing_report.prepare', 'workforce.aggregate_trend.present'] },
  };
  expect(await workforce.prepareOccupationStaffingReport(analyst, {})).toMatchObject({
    ok: true, value: { measures: [{ occupation: workforceScenario.employeeProfileDetails.occupation, employeeProfileCount: 1 }] },
  });
  accounts.set(workforceScenario, { ...fixture, analyst });
  aggregateReports.set(workforceScenario, randomUUID());
});

When('the analyst presents the report for review', async ({ workforceScenario }) => {
  const { workforce, analyst, employee } = reportAccounts(workforceScenario);
  const reportId = aggregateReportId(workforceScenario);
  expect(await workforce.presentAggregateTrend(employee, { reportId })).toEqual({ ok: false, error: { code: 'forbidden' } });
  aggregatePresentations.set(workforceScenario, await workforce.presentAggregateTrend(analyst, { reportId }));
});

Then('the report is presented as decision support rather than an individual decision', async ({ workforceScenario }) => {
  expect(aggregatePresentations.get(workforceScenario)).toEqual({
    ok: true, value: { reportId: aggregateReportId(workforceScenario), use: 'group_decision_support', individualAction: null },
  });
});

Then('any proposed individual action receives applicable human review. It also receives legal review.', async ({ workforceScenario }) => {
  const { workforce, analyst } = reportAccounts(workforceScenario);
  const reportId = aggregateReportId(workforceScenario);
  const proposalReference = 'Individually documented employment review proposal 18';
  const human = {
    ...analyst, principal: { ...analyst.principal, id: randomUUID() as ExecutionContext['principal']['id'],
      permissions: ['workforce.aggregate_trend.review.human', 'workforce.aggregate_trend.review.legal'] },
  };
  const legal = {
    ...analyst, principal: { ...analyst.principal, id: randomUUID() as ExecutionContext['principal']['id'],
      permissions: ['workforce.aggregate_trend.review.legal'] },
  };
  const humanReview = { reportId, kind: 'human' as const, reviewReference: 'Human review record 29' };
  const legalReview = { reportId, kind: 'legal' as const, reviewReference: 'Legal review record 31' };
  const pending = { proposalReference, humanReviewReference: null, legalReviewReference: null };
  expect(await workforce.presentAggregateTrend(analyst, { reportId, proposalReference })).toEqual({
    ok: true, value: { reportId, use: 'group_decision_support', individualAction: pending },
  });
  expect(await workforce.recordAggregateActionReview(analyst, humanReview)).toEqual({ ok: false, error: { code: 'forbidden' } });
  expect(await workforce.recordAggregateActionReview(human, humanReview)).toEqual({ ok: true, value: true });
  expect(await workforce.recordAggregateActionReview(human, legalReview)).toEqual({ ok: false, error: { code: 'conflict' } });
  expect(await workforce.presentAggregateTrend(analyst, { reportId })).toMatchObject({
    ok: true, value: { individualAction: { humanReviewReference: humanReview.reviewReference, legalReviewReference: null } },
  });
  expect(await workforce.recordAggregateActionReview({
    ...legal, organizationId: randomUUID() as ExecutionContext['organizationId'],
  }, legalReview)).toEqual({ ok: false, error: { code: 'conflict' } });
  expect(await workforce.recordAggregateActionReview(legal, legalReview)).toEqual({ ok: true, value: true });
  expect(await workforce.presentAggregateTrend(analyst, { reportId })).toEqual({
    ok: true, value: { reportId, use: 'group_decision_support', individualAction: {
      proposalReference, humanReviewReference: humanReview.reviewReference, legalReviewReference: legalReview.reviewReference,
    } },
  });
});
