import { randomUUID } from 'node:crypto';
import { expect } from "@playwright/test";
import { Given, When, Then } from "../../support/fixtures";

Then("the current assignment remains visible until that effective date; authorized reviewers can see the approved future change.", async ({ workforceScenario }) => {
  expect(await workforceScenario.currentEmployeeProfile()).toMatchObject({
    ok: true,
    value: {
      managerId: workforceScenario.employeeProfileDetails.managerId,
      workLocation: workforceScenario.employeeProfileDetails.workLocation,
    },
  });
  expect(await workforceScenario.currentEmployeeProfile(
    new Date(`${workforceScenario.futureAssignmentChange.effectiveDate}T00:00:00.000Z`),
  )).toMatchObject({
    ok: true,
    value: {
      managerId: workforceScenario.futureAssignmentChange.managerId,
      workLocation: workforceScenario.futureAssignmentChange.workLocation,
    },
  });
  expect(await workforceScenario.scheduledEmployeeAssignments()).toMatchObject({
    ok: true,
    value: [{
      effectiveDate: workforceScenario.futureAssignmentChange.effectiveDate,
      managerId: workforceScenario.futureAssignmentChange.managerId,
      workLocation: workforceScenario.futureAssignmentChange.workLocation,
    }],
  });
});

Given("a proposed workforce profile matches key details in an existing profile", async ({ workforceScenario }) => {
  await workforceScenario.preparePossibleDuplicateProfile();
});


When("an administrator attempts to create the profile", async ({ workforceScenario }) => {
  await workforceScenario.attemptDuplicateEmployeeProfileCreation();
});


Then("the administrator sees a possible match before finalizing a second profile.", async ({ workforceScenario }) => {
  expect(workforceScenario.duplicateProfileCreationResult).toMatchObject({
    ok: false,
    error: {
      code: "conflict",
      details: {
        possibleMatch: true,
      },
    },
  });
});


Then("neither profile is merged without an authorized decision.", async ({ workforceScenario }) => {
  expect(workforceScenario.employeeProfileId).toBeDefined();
  expect(await workforceScenario.currentEmployeeProfile()).toMatchObject({
    ok: true,
    value: {
      id: workforceScenario.employeeProfileId,
      managerId: workforceScenario.employeeProfileDetails.managerId,
      workLocation: workforceScenario.employeeProfileDetails.workLocation,
    },
  });
});

Given("an approved change moves a worker relationship from active to ended on a stated date", async ({ workforceScenario }) => {
  await workforceScenario.prepareApprovedWorkerStatusChange();
});


When("an authorized administrator records the status change", async ({ workforceScenario }) => {
  await workforceScenario.recordApprovedWorkerStatusChange();
});


Then("the record shows the stated status alongside its effective date; authorized reviewers can still access the prior status.", async ({ workforceScenario }) => {
  expect(workforceScenario.workerStatusChangeResult).toMatchObject({
    ok: true,
    value: {
      previousStatus: "active",
      status: "ended",
      effectiveDate: workforceScenario.workerStatusChange.effectiveDate,
    },
  });
  expect(await workforceScenario.workerStatusHistory()).toMatchObject({
    ok: true,
    value: [{
      previousStatus: "active",
      status: "ended",
      effectiveDate: workforceScenario.workerStatusChange.effectiveDate,
    }],
  });
});


Given('an approved worker change was entered after its effective date', async ({ workforceScenario }) => {
  await workforceScenario.prepareApprovedWorkerStatusChange(true);
  expect(await workforceScenario.scheduledEmployeeAssignments()).toMatchObject({
    ok: true, value: [{ id: expect.any(String), effectiveDate: workforceScenario.futureAssignmentChange.effectiveDate }],
  });
});


When('an authorized administrator records the late change', async ({ workforceScenario }) => {
  const change = workforceScenario.lateWorkerStatusChange;
  await workforceScenario.recordApprovedWorkerStatusChange(change, false);
  expect(workforceScenario.workerStatusChangeResult).toEqual({ ok: false, error: { code: 'forbidden' } });
  await workforceScenario.recordApprovedWorkerStatusChange({ ...change, decisionDate: '2026-02-30' });
  expect(workforceScenario.workerStatusChangeResult).toEqual({ ok: false, error: { code: 'invalid_input' } });
  expect(await workforceScenario.workerStatusHistory()).toEqual({ ok: true, value: [] });
  await workforceScenario.recordApprovedWorkerStatusChange(change);
  expect(workforceScenario.workerStatusChangeResult).toMatchObject({ ok: true });
});


Then('the record shows the decision date alongside the effective date; it identifies any affected downstream work for review.', async ({ workforceScenario }) => {
  const scheduled = await workforceScenario.scheduledEmployeeAssignments();
  if (!scheduled.ok) throw new Error('Expected a scheduled assignment');
  const [assignment] = scheduled.value as Array<{ id: string }>;
  const { effectiveDate, decisionDate, recordedAt } = workforceScenario.lateWorkerStatusChange;
  expect(await workforceScenario.workerStatusHistory()).toEqual({
    ok: true,
    value: [{
      id: expect.any(String),
      profileId: workforceScenario.employeeProfileId,
      previousStatus: 'active', status: 'ended', effectiveDate, decisionDate, recordedAt,
      affectedAssignmentIds: [assignment.id],
    }],
  });
  await workforceScenario.recordApprovedWorkerStatusChange(workforceScenario.lateWorkerStatusChange);
  expect(workforceScenario.workerStatusChangeResult).toEqual({ ok: false, error: { code: 'conflict' } });
  expect(await workforceScenario.workerStatusHistory()).toMatchObject({ ok: true, value: [{ decisionDate }] });
});


Given('a contractor has an active workforce profile', async ({ workforceScenario }) => {
  await workforceScenario.confirmContractorEngagementDetails();
  await workforceScenario.createContractorProfile();
  expect(workforceScenario.contractorProfileResult).toMatchObject({ ok: true });
  expect(await workforceScenario.readOwnContractorProfile()).toEqual({ ok: false, error: { code: 'not_found' } });
  expect(await workforceScenario.linkContractorAccount(false)).toEqual({ ok: false, error: { code: 'forbidden' } });
  expect(await workforceScenario.linkContractorAccount()).toEqual({ ok: true, value: true });
  expect(await workforceScenario.linkContractorAccount()).toEqual({ ok: false, error: { code: 'conflict' } });
});


When('the contractor reviews the profile', async ({ workforceScenario }) => {
  expect(await workforceScenario.readOwnContractorProfile()).toMatchObject({ ok: true });
  expect(await workforceScenario.readOwnContractorProfile('unlinked')).toEqual({ ok: false, error: { code: 'not_found' } });
  expect(await workforceScenario.readOwnContractorProfile('other_organization')).toEqual({ ok: false, error: { code: 'not_found' } });
  expect(await workforceScenario.readOwnContractorProfile('client')).toEqual({ ok: false, error: { code: 'forbidden' } });
});


Then('the contractor can see the profile information available to them; any information needing correction is identifiable.', async ({ workforceScenario }) => {
  const { workDetails, occupation } = workforceScenario.contractorProfileDetails;
  expect(await workforceScenario.readOwnContractorProfile()).toEqual({
    ok: true,
    value: { workDetails, occupation, engagementCategory: 'contractor', correctionFields: ['workDetails', 'occupation'] },
  });
});

const correctedContractorOccupation = 'Payroll implementation consultant';


Given('a contractor believes a personal detail in the workforce profile is inaccurate', async ({ workforceScenario }) => {
  await workforceScenario.confirmContractorEngagementDetails();
  await workforceScenario.createContractorProfile();
  expect(await workforceScenario.linkContractorAccount()).toEqual({ ok: true, value: true });
  expect(await workforceScenario.readOwnContractorProfile()).toMatchObject({
    ok: true, value: { occupation: workforceScenario.contractorProfileDetails.occupation },
  });
});


When('the contractor submits a correction request with the accurate detail', async ({ workforceScenario }) => {
  expect(await workforceScenario.submitContractorCorrection(correctedContractorOccupation, false)).toEqual({
    ok: false, error: { code: 'not_found' },
  });
  expect(await workforceScenario.submitContractorCorrection('  ')).toEqual({ ok: false, error: { code: 'invalid_input' } });
  const submitted = await workforceScenario.submitContractorCorrection(correctedContractorOccupation);
  if (!submitted.ok) throw new Error('Expected a pending contractor correction request');
  workforceScenario.contractorCorrectionRequestId = submitted.value.id;
  expect(await workforceScenario.submitContractorCorrection('Different occupation')).toEqual({ ok: false, error: { code: 'conflict' } });
});


Then('an authorized record owner can review the request; its status is visible to the contractor while awaiting a decision.', async ({ workforceScenario }) => {
  const expectedRequest = {
    id: workforceScenario.contractorCorrectionRequestId,
    field: 'occupation', proposedValue: correctedContractorOccupation, status: 'pending',
  };
  expect(await workforceScenario.reviewContractorCorrections()).toEqual({ ok: true, value: [expectedRequest] });
  expect(await workforceScenario.reviewContractorCorrections(false)).toEqual({ ok: false, error: { code: 'forbidden' } });
  expect(await workforceScenario.reviewContractorCorrections(true, false)).toEqual({ ok: true, value: [] });
  expect(await workforceScenario.readOwnContractorCorrection()).toEqual({ ok: true, value: expectedRequest });
  expect(await workforceScenario.readOwnContractorCorrection(false)).toEqual({ ok: false, error: { code: 'not_found' } });
  expect(await workforceScenario.readOwnContractorProfile()).toMatchObject({
    ok: true, value: { occupation: workforceScenario.contractorProfileDetails.occupation },
  });
});


Given('a contractor is signed in to the workforce record service', async ({ workforceScenario }) => {
  await workforceScenario.confirmContractorEngagementDetails();
  await workforceScenario.createContractorProfile();
  expect(await workforceScenario.linkContractorAccount()).toEqual({ ok: true, value: true });
  await workforceScenario.createOtherContractorProfile();
});


When("the contractor requests another person's profile", async ({ workforceScenario }) => {
  expect(await workforceScenario.reviewContractorProfile(workforceScenario.contractorProfileId)).toEqual({
    ok: true,
    value: {
      access: 'available',
      profile: {
        workDetails: workforceScenario.contractorProfileDetails.workDetails,
        occupation: workforceScenario.contractorProfileDetails.occupation,
        engagementCategory: 'contractor',
        correctionFields: ['workDetails', 'occupation'],
      },
    },
  });
  expect(await workforceScenario.reviewContractorProfile(workforceScenario.otherContractorProfileId)).toMatchObject({
    ok: true, value: { access: 'unavailable' },
  });
});


Then("the other person's profile information is not disclosed; an unavailable message appears to the contractor.", async ({ workforceScenario }) => {
  const unavailable = { ok: true, value: { access: 'unavailable', message: 'Contractor profile unavailable.' } };
  expect(await workforceScenario.reviewContractorProfile(workforceScenario.otherContractorProfileId)).toEqual(unavailable);
  expect(await workforceScenario.reviewContractorProfile(randomUUID())).toEqual(unavailable);
});

const requestedEmployeeInformation = 'The identifier used for my reporting manager';
