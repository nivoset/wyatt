import { expect } from '@playwright/test';
import { Given, When, Then } from '../../support/fixtures';


Given('an employee has submitted worked hours for review', async ({ timekeepingScenario }) => {
  await timekeepingScenario.submitShiftsForReview();
});

When('an authorized approver records a decision on the submitted time record', async ({ timekeepingScenario }) => {
  await timekeepingScenario.recordSubmittedShiftReviews();
});

Then('the employee can see whether the record was approved or returned for correction', async ({ timekeepingScenario }) => {
  expect(timekeepingScenario.submittedShiftReviews).toMatchObject([
    { ok: true, value: { decision: 'approved' } },
    { ok: true, value: { decision: 'returned', reason: timekeepingScenario.shiftReturnReason } },
  ]);
  expect(timekeepingScenario.employeeShiftReviews).toEqual(timekeepingScenario.submittedShiftReviews);
  expect(timekeepingScenario.repeatedShiftReview).toEqual({ ok: false, error: { code: 'conflict' } });
  expect(timekeepingScenario.otherEmployeeShiftReview).toEqual({ ok: false, error: { code: 'not_found' } });
});

Given('an approver finds an error in a submitted time record', async ({ timekeepingScenario }) => {
  await timekeepingScenario.submitIncorrectShiftForReview();
});

When('the approver declines the record, stating the issue', async ({ timekeepingScenario }) => {
  await timekeepingScenario.declineIncorrectShift();
});

Then('the worker can see the decision, including the next correction step', async ({ timekeepingScenario }) => {
  expect(timekeepingScenario.declinedShiftReview).toMatchObject({
    ok: true,
    value: {
      decision: 'returned',
      reason: timekeepingScenario.shiftDeclineReason,
      nextAction: 'request_correction',
    },
  });
  await timekeepingScenario.followDeclinedShiftCorrectionStep();
  expect(timekeepingScenario.workerDeclinedShiftReview).toEqual(timekeepingScenario.declinedShiftReview);
  expect(timekeepingScenario.submittedFollowUpCorrection).toMatchObject({
    ok: true,
    value: { status: 'pending', proposedShift: timekeepingScenario.correctedShift },
  });
});

Given('a worker has overlapping shifts or a schedule that conflicts with approved time away', async ({ timekeepingScenario }) => {
  await timekeepingScenario.setUpConflictingSchedule();
});

When('an administrator reviews the schedule conflict', async ({ timekeepingScenario }) => {
  expect(await timekeepingScenario.reviewScheduleConflicts(false)).toEqual({ ok: false, error: { code: 'forbidden' } });
  await timekeepingScenario.reviewScheduleConflicts();
});

Then('the conflicting assignments are identifiable before the schedule is finalized', async ({ timekeepingScenario }) => {
  expect(timekeepingScenario.scheduleConflictReview).toEqual({
    ok: true,
    value: {
      conflicts: [
        { kind: 'overlapping_shifts', firstShiftIndex: 0, secondShiftIndex: 1 },
        { kind: 'approved_time_away', shiftIndex: 0, timeAwayReference: 'APPROVED-AWAY-101' },
        { kind: 'approved_time_away', shiftIndex: 1, timeAwayReference: 'APPROVED-AWAY-101' },
        { kind: 'approved_time_away', shiftIndex: 2, timeAwayReference: 'APPROVED-AWAY-101' },
      ],
    },
  });
});

Given('a time record requires approval; its assigned approver is unavailable', async ({ timekeepingScenario }) => {
  await timekeepingScenario.setUpUnavailableApprover();
});

When('an administrator reviews the pending approval', async ({ timekeepingScenario }) => {
  expect(await timekeepingScenario.readPendingApprovalRoute(false)).toEqual({ ok: false, error: { code: 'forbidden' } });
  await timekeepingScenario.readPendingApprovalRoute();
});

Then('the administrator can identify the pending item, including its configured reassignment or escalation route', async ({ timekeepingScenario }) => {
  expect(timekeepingScenario.pendingApprovalRouteReview).toEqual({
    ok: true,
    value: {
      ...timekeepingScenario.pendingApprovalRoute,
      status: 'pending',
      assignedApproverAvailability: 'unavailable',
      configuredAt: expect.any(Date),
    },
  });
  expect(await timekeepingScenario.finishRoutedApproval()).toMatchObject({ ok: true, value: { decision: 'approved' } });
  expect(await timekeepingScenario.readPendingApprovalRoute()).toEqual({ ok: false, error: { code: 'not_found' } });
});

Given('an employee wants time away on specified dates', async ({ timekeepingScenario }) => {
  await timekeepingScenario.setUpTimeAwayRequest();
});

When('the employee submits a request under the applicable policy', async ({ timekeepingScenario }) => {
  expect(await timekeepingScenario.submitTimeAwayRequest({ policyReference: 'UNKNOWN-POLICY' })).toEqual({
    ok: false, error: { code: 'conflict' },
  });
  expect(await timekeepingScenario.submitTimeAwayRequest({ endDate: '2026-01-19' })).toEqual({
    ok: false, error: { code: 'invalid_input' },
  });
  expect(await timekeepingScenario.submitTimeAwayRequest()).toEqual({ ok: true, value: expect.any(String) });
  expect(await timekeepingScenario.submitTimeAwayRequest({ endDate: '2026-01-23' })).toEqual({
    ok: false, error: { code: 'conflict' },
  });
});

Then('the employee can see the request status, including any decision or request for information', async ({ timekeepingScenario }) => {
  expect(await timekeepingScenario.readTimeAwayRequest(false)).toEqual({ ok: false, error: { code: 'not_found' } });
  expect(await timekeepingScenario.readTimeAwayRequest(true)).toEqual({
    ok: true,
    value: { ...timekeepingScenario.timeAwayRequest, id: expect.any(String), status: 'pending', submittedAt: expect.any(Date) },
  });
});

Given('a leave request is awaiting an authorized decision', async ({ timekeepingScenario }) => {
  await timekeepingScenario.setUpTimeAwayRequest();
  expect(await timekeepingScenario.submitTimeAwayRequest()).toMatchObject({ ok: true });
  expect(await timekeepingScenario.readTimeAwayRequest(true)).toMatchObject({ ok: true, value: { status: 'pending' } });
});

When('an authorized approver approves or declines the request', async ({ timekeepingScenario }) => {
  expect(await timekeepingScenario.decideTimeAwayRequest('approved', 'unprivileged')).toEqual({
    ok: false, error: { code: 'forbidden' },
  });
  expect(await timekeepingScenario.decideTimeAwayRequest('approved', 'requester')).toEqual({
    ok: false, error: { code: 'conflict' },
  });
  expect(await timekeepingScenario.decideTimeAwayRequest('approved')).toEqual({ ok: true, value: true });
  expect(await timekeepingScenario.decideTimeAwayRequest('declined')).toEqual({
    ok: false, error: { code: 'conflict' },
  });
});

Then('the worker can see the decision, including relevant dates', async ({ timekeepingScenario }) => {
  expect(await timekeepingScenario.readTimeAwayRequest(false)).toEqual({ ok: false, error: { code: 'not_found' } });
  expect(await timekeepingScenario.readTimeAwayRequest(true)).toEqual({
    ok: true,
    value: {
      ...timekeepingScenario.timeAwayRequest,
      id: expect.any(String),
      status: 'approved',
      submittedAt: expect.any(Date),
      decidedAt: expect.any(Date),
    },
  });
});

Given('an employee has received a decision denying requested time away', async ({ timekeepingScenario }) => {
  await timekeepingScenario.setUpTimeAwayRequest();
  expect(await timekeepingScenario.submitTimeAwayRequest()).toMatchObject({ ok: true });
  expect(await timekeepingScenario.decideTimeAwayRequest('declined', 'approver', timekeepingScenario.timeAwayDeclineReason))
    .toEqual({ ok: true, value: true });
});

When('the employee reviews the decision', async ({ timekeepingScenario }) => {
  expect(await timekeepingScenario.readTimeAwayRequest(false)).toEqual({ ok: false, error: { code: 'not_found' } });
  timekeepingScenario.timeAwayRequestReview = await timekeepingScenario.readTimeAwayRequest(true);
});

Then('the employee can see the decision, including any stated reason or next review route', async ({ timekeepingScenario }) => {
  expect(timekeepingScenario.timeAwayRequestReview).toEqual({
    ok: true,
    value: {
      ...timekeepingScenario.timeAwayRequest,
      id: expect.any(String),
      status: 'declined',
      submittedAt: expect.any(Date),
      decidedAt: expect.any(Date),
      decisionReason: timekeepingScenario.timeAwayDeclineReason,
    },
  });
});
