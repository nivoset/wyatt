import { expect } from '@playwright/test';
import { Given, When, Then } from '../../support/fixtures';


Given('an administrator is reviewing a published shift with no completed time record', async ({ timekeepingScenario }) => {
  await timekeepingScenario.setUpAdministratorWithMissingClockOut();
});

When('the administrator records the missing clock-out issue with an explanation and selects correction as the next action', async ({ timekeepingScenario }) => {
  await timekeepingScenario.documentMissingClockOutForCorrection();
});

Then('the issue note identifies the worker and shift, preserves the explanation and selected action, and leaves the published shift unchanged', async ({ timekeepingScenario }) => {
  expect(timekeepingScenario.expectedExceptionShiftId).toEqual(expect.any(String));
  expect(timekeepingScenario.expectedExceptionEmployeePrincipalId).toEqual(expect.any(String));
  expect(timekeepingScenario.documentedTimeRecordException).toMatchObject({
    ok: true,
    value: {
      scheduleShiftId: timekeepingScenario.expectedExceptionShiftId,
      employeePrincipalId: timekeepingScenario.expectedExceptionEmployeePrincipalId,
      issue: 'missing_clock_out',
      description: timekeepingScenario.exceptionDescription,
      nextAction: 'correction',
    },
  });
  await expect(timekeepingScenario.isPublishedShiftUnchanged()).resolves.toBe(true);
});
Given('an administrator is reviewing two time records they have identified as a duplicate-punch pair', async ({ timekeepingScenario }) => {
  await timekeepingScenario.setUpAdministratorWithDuplicatePunchPair();
});

When('the administrator records a duplicate-punch note for both records with an explanation and selects review as the next action', async ({ timekeepingScenario }) => {
  await timekeepingScenario.documentDuplicatePunchPairForReview();
});

Then('the note identifies both records and their worker, preserves the explanation and selected action, and leaves both submitted records unchanged', async ({ timekeepingScenario }) => {
  expect(timekeepingScenario.expectedDuplicatePunchRecordIds).toHaveLength(2);
  expect(timekeepingScenario.documentedTimeRecordException).toMatchObject({
    ok: true,
    value: {
      issue: 'duplicate_punch',
      workedShiftIds: timekeepingScenario.expectedDuplicatePunchRecordIds,
      employeePrincipalId: timekeepingScenario.expectedExceptionEmployeePrincipalId,
      description: timekeepingScenario.duplicatePunchDescription,
      nextAction: 'review',
    },
  });
  await expect(timekeepingScenario.areDuplicatePunchRecordsUnchanged()).resolves.toBe(true);
});
Given(/^an administrator is reviewing a (.+) case$/, async ({ timekeepingScenario }, exception: string) => {
  await timekeepingScenario.setUpAdministratorForException(exception);
});

When(/^the administrator records the exception note with an explanation and selects (.+) as the next action$/, async ({ timekeepingScenario }, action: string) => {
  await timekeepingScenario.documentExceptionCase(action);
});

Then('the note identifies the affected worker and relevant records, preserves the explanation and selected action, and leaves source records unchanged', async ({ timekeepingScenario }) => {
  expect(timekeepingScenario.documentedExceptionCase).toMatchObject({
    ok: true,
    value: {
      issue: timekeepingScenario.expectedExceptionIssue,
      employeePrincipalId: timekeepingScenario.expectedExceptionEmployeePrincipalId,
      description: timekeepingScenario.exceptionCaseDescription,
      nextAction: timekeepingScenario.expectedExceptionAction,
    },
  });
  if (timekeepingScenario.expectedExceptionIssue === 'late_submitted_hours') {
    expect(timekeepingScenario.documentedExceptionCase).toMatchObject({
      value: { workedShiftId: timekeepingScenario.expectedWorkedShiftId },
    });
  } else {
    expect(timekeepingScenario.documentedExceptionCase).toMatchObject({
      value: { scheduleShiftId: timekeepingScenario.expectedExceptionShiftId },
    });
  }
  if (timekeepingScenario.expectedExceptionIssue === 'shift_differs_from_schedule') {
    expect(timekeepingScenario.documentedExceptionCase).toMatchObject({
      value: { workedShiftId: timekeepingScenario.expectedWorkedShiftId },
    });
  }
  await expect(timekeepingScenario.isExceptionCaseSourceUnchanged()).resolves.toBe(true);
});
