import { randomUUID } from 'node:crypto';
import { expect } from '@playwright/test';
import type { ExecutionContext } from '@wyatt/kernel';
import type { WorkforceScenario } from '../../support/workforce-scenario';
import { Given, When, Then } from '../../support/fixtures';
import { accounts, aggregatePresentations, aggregateReportId, aggregateReports, purpose, reportAccounts, type Accounts } from './staffing-report-step-helpers';

const managerReports = new WeakMap<WorkforceScenario, Awaited<ReturnType<Accounts['workforce']['getOwnTeamPlanningReport']>>>();

function saveManagerReportAccount(workforceScenario: WorkforceScenario, fixture: Accounts) {
  const { administrator } = fixture;
  const managerId = workforceScenario.employeeProfileDetails.managerId;
  const manager = {
    ...administrator, principal: {
      ...administrator.principal, id: managerId as ExecutionContext['principal']['id'],
      permissions: ['workforce.team_planning_report.read'],
    },
  };
  accounts.set(workforceScenario, { ...fixture, analyst: manager });
}

Given('a manager has permission to view an aggregated report for a defined staffing purpose', async ({ workforceScenario }) => {
  const fixture = await workforceScenario.prepareStaffingReportAccounts();
  const { administrator, workforce } = fixture;
  const profiles = { ...administrator, principal: { ...administrator.principal, permissions: ['workforce.employee_profile.create'] } };
  const managerId = workforceScenario.employeeProfileDetails.managerId;
  for (const assignedManagerId of [managerId, managerId, managerId, managerId, randomUUID()]) {
    expect(await workforce.createEmployeeProfile(profiles, {
      ...workforceScenario.employeeProfileDetails, personId: randomUUID(), managerId: assignedManagerId,
    })).toMatchObject({ ok: true });
  }
  saveManagerReportAccount(workforceScenario, fixture);
});

When('the manager reviews the report', async ({ workforceScenario }) => {
  const { workforce, employee, analyst: manager } = reportAccounts(workforceScenario);
  expect(await workforce.getOwnTeamPlanningReport(employee, {})).toEqual({ ok: false, error: { code: 'forbidden' } });
  managerReports.set(workforceScenario, await workforce.getOwnTeamPlanningReport(manager, {}));
});

Then('the manager sees the stated metric definition, reporting period, relevant data limitations', async ({ workforceScenario }) => {
  const { analyst: manager } = reportAccounts(workforceScenario);
  expect(managerReports.get(workforceScenario)).toMatchObject({
    ok: true, value: {
      purpose: 'team_staffing_planning', period: { kind: 'snapshot', asOf: manager.now },
      metricDefinition: 'Number of employee profiles assigned directly to the signed-in manager on the snapshot date.',
      limitations: [
        'Counts use recorded profile assignments.',
        'An employee profile count does not measure vacancies, availability, or full-time equivalents.',
      ],
    },
  });
});

Then('the report does not expose worker-level details the manager does not need', async ({ workforceScenario }) => {
  const { workforce, analyst: manager } = reportAccounts(workforceScenario);
  const report = managerReports.get(workforceScenario);
  if (!report?.ok) throw new Error('Expected an authorized team planning report');
  expect(Object.keys(report.value).sort()).toEqual([
    'disclosure', 'employeeProfileCount', 'limitations', 'metricDefinition', 'period', 'purpose',
  ]);
  expect(report.value.employeeProfileCount).toBe(5);
  expect(report.value.disclosure).toBe('available');
  expect(await workforce.getOwnTeamPlanningReport({
    ...manager, organizationId: randomUUID() as ExecutionContext['organizationId'],
  }, {})).toMatchObject({ ok: true, value: { employeeProfileCount: null, disclosure: 'suppressed_small_team' } });
});

Given('a requested team breakdown could identify a worker because the group is small', async ({ workforceScenario }) => {
  const fixture = await workforceScenario.prepareStaffingReportAccounts();
  const { administrator, workforce } = fixture;
  const analyst = {
    ...administrator, principal: { ...administrator.principal, permissions: ['workforce.staffing_report.prepare'] },
  };
  expect(await workforce.prepareStaffingReport(analyst, { purpose, measures: ['employee_profile_count'] }))
    .toMatchObject({ ok: true, value: { measures: [{ measure: 'employee_profile_count', count: 1 }] } });
  saveManagerReportAccount(workforceScenario, fixture);
});

When('the manager views the report', async ({ workforceScenario }) => {
  const { workforce, analyst: manager } = reportAccounts(workforceScenario);
  managerReports.set(workforceScenario, await workforce.getOwnTeamPlanningReport(manager, {}));
});

Then('the risky detail is suppressed or combined', async ({ workforceScenario }) => {
  const report = managerReports.get(workforceScenario);
  if (!report?.ok) throw new Error('Expected a protected team planning report');
  expect(report.value.employeeProfileCount).toBeNull();
  expect(Object.keys(report.value).sort()).toEqual([
    'disclosure', 'employeeProfileCount', 'limitations', 'metricDefinition', 'period', 'purpose',
  ]);
});

Then('the manager sees that the detail is unavailable because disclosure risk remains', async ({ workforceScenario }) => {
  expect(managerReports.get(workforceScenario)).toMatchObject({
    ok: true, value: { disclosure: 'suppressed_small_team' },
  });
});

const proposedDecisionReview = {
  source: 'automated_score',
  scope: 'Team staffing scorecard for the current planning period',
  limitations: 'The score summarizes staffing patterns and does not assess individual performance.',
} as const;

Given('a manager proposes to use a workforce trend or automated score to make an individual employment decision', async ({ workforceScenario }) => {
  const fixture = await workforceScenario.prepareStaffingReportAccounts();
  const { administrator } = fixture;
  const manager = {
    ...administrator, principal: {
      ...administrator.principal,
      id: workforceScenario.employeeProfileDetails.managerId as ExecutionContext['principal']['id'],
      permissions: ['workforce.aggregate_trend.present'],
    },
  };
  accounts.set(workforceScenario, { ...fixture, analyst: manager });
  aggregateReports.set(workforceScenario, randomUUID());
});

When('the manager submits the proposed use for review', async ({ workforceScenario }) => {
  const { workforce, analyst: manager, employee } = reportAccounts(workforceScenario);
  const input = {
    reportId: aggregateReportId(workforceScenario),
    proposalReference: 'Employment decision request 42',
    decisionReview: proposedDecisionReview,
  };
  expect(await workforce.presentAggregateTrend(employee, input)).toEqual({ ok: false, error: { code: 'forbidden' } });
  expect(await workforce.presentAggregateTrend(manager, {
    ...input, decisionReview: { ...proposedDecisionReview, limitations: '' },
  })).toEqual({ ok: false, error: { code: 'invalid_input' } });
  expect(await workforce.presentAggregateTrend(manager, input)).toMatchObject({
    ok: true, value: { individualAction: {
      proposalReference: input.proposalReference, humanReviewReference: null, legalReviewReference: null,
    } },
  });
  expect(await workforce.presentAggregateTrend(manager, {
    ...input, decisionReview: { ...proposedDecisionReview, source: 'workforce_trend' },
  })).toEqual({ ok: false, error: { code: 'conflict' } });
  const reviewer = {
    ...manager, principal: {
      ...manager.principal, id: randomUUID() as ExecutionContext['principal']['id'],
      permissions: ['workforce.aggregate_trend.review.human'],
    },
  };
  const review = { reportId: input.reportId, forReview: true } as const;
  expect(await workforce.presentAggregateTrend(manager, review)).toEqual({ ok: false, error: { code: 'forbidden' } });
  expect(await workforce.presentAggregateTrend({
    ...reviewer, organizationId: randomUUID() as ExecutionContext['organizationId'],
  }, review)).toMatchObject({ ok: true, value: { individualAction: null } });
  aggregatePresentations.set(workforceScenario, await workforce.presentAggregateTrend(reviewer, review));
});

Then("the report's scope is considered with its limitations before the decision", async ({ workforceScenario }) => {
  expect(aggregatePresentations.get(workforceScenario)).toMatchObject({
    ok: true, value: {
      use: 'group_decision_support',
      individualAction: { humanReviewReference: null, legalReviewReference: null },
      decisionReview: proposedDecisionReview,
    },
  });
});

Then('any applicable discrimination or automated-decision safeguards are identified', async ({ workforceScenario }) => {
  expect(aggregatePresentations.get(workforceScenario)).toMatchObject({
    ok: true, value: { decisionReview: { safeguards: ['discrimination_review', 'automated_decision_review'] } },
  });
  const { workforce, analyst: manager } = reportAccounts(workforceScenario);
  expect(await workforce.presentAggregateTrend(manager, {
    reportId: randomUUID(), proposalReference: 'Employment decision request 43',
    decisionReview: { ...proposedDecisionReview, source: 'workforce_trend' },
  })).toMatchObject({ ok: true, value: { decisionReview: { safeguards: ['discrimination_review'] } } });
});

const reportAccessRequests = new WeakMap<WorkforceScenario, {
  allowed: string;
  wrongPurpose: string;
  wrongRole: string;
  profileId: string;
}>();

function accessRequests(scenario: WorkforceScenario) {
  const requests = reportAccessRequests.get(scenario);
  if (!requests) throw new Error('Expected workforce report access requests');
  return requests;
}

Given('a workforce report includes personal data when a user requests access', async ({ workforceScenario }) => {
  const fixture = await workforceScenario.prepareStaffingReportAccounts();
  const { workforce, administrator, employee } = fixture;
  const creator = {
    ...administrator, principal: { ...administrator.principal, permissions: ['workforce.employee_profile.create'] },
  };
  const profile = await workforce.createEmployeeProfile(creator, {
    ...workforceScenario.employeeProfileDetails, personId: randomUUID(),
  });
  if (!profile.ok) throw new Error('Expected an employee assignment report source');
  const requests = { allowed: randomUUID(), wrongPurpose: randomUUID(), wrongRole: randomUUID(), profileId: profile.value.id };
  const analyst = {
    ...employee, principal: { ...employee.principal, permissions: ['workforce.report.assignment_detail.read'] },
  };
  accounts.set(workforceScenario, { ...fixture, analyst });
  reportAccessRequests.set(workforceScenario, requests);

  expect(await workforce.requestWorkforceReportAccess(analyst, {
    requestId: requests.allowed, profileId: requests.profileId, purpose: 'assignment_review',
  })).toEqual({ ok: true, value: true });
  expect(await workforce.requestWorkforceReportAccess(analyst, {
    requestId: requests.wrongPurpose, profileId: requests.profileId, purpose: 'staffing_planning',
  })).toEqual({ ok: true, value: true });
  expect(await workforce.requestWorkforceReportAccess(employee, {
    requestId: requests.wrongRole, profileId: requests.profileId, purpose: 'assignment_review',
  })).toEqual({ ok: true, value: true });
  expect(await workforce.readAuthorizedWorkforceReport(analyst, { requestId: requests.allowed }))
    .toEqual({ ok: false, error: { code: 'forbidden' } });
});

When('the access owner reviews the request', async ({ workforceScenario }) => {
  const { workforce, administrator, analyst } = reportAccounts(workforceScenario);
  const requests = accessRequests(workforceScenario);
  const reviewer = {
    ...administrator, principal: { ...administrator.principal, permissions: ['workforce.report.access.review'] },
  };
  expect(await workforce.reviewWorkforceReportAccess(analyst, { requestId: requests.allowed }))
    .toEqual({ ok: false, error: { code: 'forbidden' } });
  expect(await workforce.reviewWorkforceReportAccess({
    ...analyst, principal: { ...analyst.principal, permissions: ['workforce.report.access.review'] },
  }, { requestId: requests.allowed })).toEqual({ ok: false, error: { code: 'not_found' } });
  expect(await workforce.reviewWorkforceReportAccess({
    ...reviewer, organizationId: randomUUID() as ExecutionContext['organizationId'],
  }, { requestId: requests.allowed })).toEqual({ ok: false, error: { code: 'not_found' } });

  for (const [requestId, outcome] of [[requests.allowed, 'granted'], [requests.wrongPurpose, 'denied'], [requests.wrongRole, 'denied']]) {
    expect(await workforce.reviewWorkforceReportAccess(reviewer, { requestId }))
      .toMatchObject({ ok: true, value: { outcome } });
  }
});

Then("access is granted only when the user's role, considered alongside the stated purpose, justifies the report detail", async ({ workforceScenario }) => {
  const { workforce, analyst, employee } = reportAccounts(workforceScenario);
  const requests = accessRequests(workforceScenario);
  expect(await workforce.readAuthorizedWorkforceReport(analyst, { requestId: requests.allowed })).toEqual({
    ok: true, value: {
      jobTitle: workforceScenario.employeeProfileDetails.jobTitle, workLocation: workforceScenario.employeeProfileDetails.workLocation,
    },
  });
  for (const requestId of [requests.wrongPurpose, requests.wrongRole]) {
    expect(await workforce.readAuthorizedWorkforceReport(analyst, { requestId }))
      .toEqual({ ok: false, error: { code: 'forbidden' } });
  }
  expect(await workforce.readAuthorizedWorkforceReport(employee, { requestId: requests.allowed }))
    .toEqual({ ok: false, error: { code: 'forbidden' } });
  expect(await workforce.readAuthorizedWorkforceReport({
    ...analyst, principal: { ...analyst.principal, id: randomUUID() as ExecutionContext['principal']['id'] },
  }, { requestId: requests.allowed })).toEqual({ ok: false, error: { code: 'forbidden' } });
});

Then('the access decision is recorded for later review', async ({ workforceScenario }) => {
  const { workforce, administrator, analyst } = reportAccounts(workforceScenario);
  const requests = accessRequests(workforceScenario);
  const reviewer = {
    ...administrator, principal: { ...administrator.principal, permissions: ['workforce.report.access.review'] },
    now: new Date(administrator.now.getTime() + 1000),
  };
  for (const [requestId, purpose, requesterHadDetailPermission, outcome] of [
    [requests.allowed, 'assignment_review', true, 'granted'],
    [requests.wrongPurpose, 'staffing_planning', true, 'denied'],
    [requests.wrongRole, 'assignment_review', false, 'denied'],
  ] as const) {
    expect(await workforce.getWorkforceReportAccessDecision(reviewer, { requestId })).toEqual({
      ok: true, value: {
        requestId, profileId: requests.profileId, purpose, requesterId: analyst.principal.id,
        requesterHadDetailPermission, outcome, reviewedBy: administrator.principal.id, reviewedAt: administrator.now,
      },
    });
  }
});
