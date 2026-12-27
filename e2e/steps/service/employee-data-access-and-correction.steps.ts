import { randomUUID } from 'node:crypto';
import { expect } from "@playwright/test";
import { Given, When, Then } from "../../support/fixtures";
import { requestedEmployeeInformation } from './employee-data-access-step-helpers';

Given('an employee cannot see a personal-data item they believe the organization holds', async ({ workforceScenario }) => {
  await workforceScenario.prepareOwnEmployeeProfile();
  await workforceScenario.reviewOwnEmployeeProfile();
  expect(workforceScenario.employeeOwnProfileResult).toMatchObject({ ok: true });
  expect(JSON.stringify(workforceScenario.employeeOwnProfileResult)).not.toContain(workforceScenario.employeeProfileDetails.managerId);
});


When('the employee submits a request for access to that data', async ({ workforceScenario }) => {
  expect(await workforceScenario.submitOwnEmployeeInformationRequest(requestedEmployeeInformation, true)).toEqual({
    ok: false, error: { code: 'not_found' },
  });
  const result = await workforceScenario.submitOwnEmployeeInformationRequest(requestedEmployeeInformation);
  if (!result.ok) throw new Error('Expected a routed employee information request');
  workforceScenario.employeeInformationRequestId = result.value.requestId;
  expect(result.value).toEqual({
    requestId: expect.any(String), route: 'personal_data_access_review', status: 'pending',
  });
});


Then("the request is routed under the applicable access process; the employee receives an outcome without exposing another person's data.", async ({ workforceScenario }) => {
  const requestId = workforceScenario.employeeInformationRequestId;
  expect(await workforceScenario.reviewEmployeeInformationQueue()).toEqual({
    ok: true,
    value: [{
      requestId, employeeProfileId: workforceScenario.employeeProfileId,
      requestedInformation: requestedEmployeeInformation, submittedAt: expect.any(Date),
    }],
  });
  expect(await workforceScenario.reviewEmployeeInformationQueue(false)).toEqual({ ok: false, error: { code: 'forbidden' } });
  expect(await workforceScenario.reviewEmployeeInformationQueue(true, false)).toEqual({ ok: true, value: [] });
  expect(await workforceScenario.readOwnEmployeeInformationRequest()).toEqual({
    ok: true, value: { requestId, route: 'personal_data_access_review', status: 'pending' },
  });
  expect(await workforceScenario.decideEmployeeInformationRequest('provided_separately', true)).toEqual({ ok: false, error: { code: 'conflict' } });
  expect(await workforceScenario.decideEmployeeInformationRequest('unavailable')).toEqual({ ok: true, value: true });
  expect(await workforceScenario.decideEmployeeInformationRequest('provided_separately')).toEqual({ ok: false, error: { code: 'conflict' } });
  expect(await workforceScenario.reviewEmployeeInformationQueue()).toEqual({ ok: true, value: [] });
  expect(await workforceScenario.readOwnEmployeeInformationRequest(true)).toEqual({ ok: false, error: { code: 'not_found' } });
  expect(await workforceScenario.readOwnEmployeeInformationRequest()).toEqual({
    ok: true, value: { requestId, route: 'personal_data_access_review', status: 'decided', outcome: 'unavailable' },
  });
});


Given('the employee finds an error in personal information submitted during onboarding', async ({ workforceScenario }) => {
  await workforceScenario.prepareOwnProfileCorrectionRequest();
  await workforceScenario.reviewOwnEmployeeProfile();
  expect(workforceScenario.employeeOwnProfileResult).toMatchObject({
    ok: true, value: { occupation: workforceScenario.employeeProfileDetails.occupation },
  });
  expect(workforceScenario.employeeProfileDetails.occupation)
    .not.toBe(workforceScenario.employeeCorrectionRequestDetails.proposedValue);
});


When('the employee asks the responsible contact to correct it', async ({ workforceScenario }) => {
  await workforceScenario.submitOwnProfileCorrectionRequest();
  expect(workforceScenario.ownProfileCorrectionRequestResult).toMatchObject({
    ok: true, value: { ...workforceScenario.employeeCorrectionRequestDetails, status: 'pending' },
  });
  expect(await workforceScenario.pendingOwnProfileCorrectionRequestsForRecordOwner()).toMatchObject({
    ok: true, value: [{ ...workforceScenario.employeeCorrectionRequestDetails, status: 'pending' }],
  });
});


Then('the employee can identify the request status or route for resolving a disputed correction', async ({ workforceScenario }) => {
  const reason = 'The onboarding record owner needs further documentation to confirm the requested occupation.';
  await workforceScenario.declineOwnProfileCorrectionRequest(reason);
  expect(workforceScenario.employeeCorrectionOutcomeResult).toMatchObject({
    ok: true,
    value: { ...workforceScenario.employeeCorrectionRequestDetails, status: 'declined', reasons: [reason] },
  });
  await workforceScenario.reviewOwnEmployeeProfile();
  expect(workforceScenario.employeeOwnProfileResult).toMatchObject({
    ok: true, value: { occupation: workforceScenario.employeeProfileDetails.occupation },
  });
});
