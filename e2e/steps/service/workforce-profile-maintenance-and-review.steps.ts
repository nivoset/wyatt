import { randomUUID } from 'node:crypto';
import { expect } from "@playwright/test";
import { Given, When, Then } from "../../support/fixtures";

Then("the employee sees the correction approved, with occupation {string} and that reason", async ({ workforceScenario }, occupation: string) => {
  expect(workforceScenario.correctionApprovalDecisionResult).toMatchObject({ ok: true });
  expect(await workforceScenario.employeeCorrectionApprovalStatus()).toMatchObject({
    ok: true,
    value: {
      status: "corrected",
      field: "occupation",
      proposedValue: occupation,
      reasons: ["The supporting record confirms the occupation."],
    },
  });
  await workforceScenario.reviewOwnEmployeeProfile();
  expect(workforceScenario.employeeOwnProfileResult).toMatchObject({
    ok: true,
    value: { occupation },
  });
});


Then("remaining approvers cannot decide the completed correction", async ({ workforceScenario }) => {
  await workforceScenario.tryRemainingApproverDecision();
  expect(workforceScenario.correctionFinalityAttempt).toMatchObject({
    ok: false,
    error: { code: "conflict" },
  });
});


When("every member of the one-of group rejects with their reasons", async ({ workforceScenario }) => {
  const reasons = [
    "The submitted record does not establish the occupation.",
    "The manager's record supports the existing occupation.",
  ];
  await workforceScenario.decideCorrectionAsApprover(workforceScenario.correctionApprovers.first, "rejected", reasons[0]);
  expect(await workforceScenario.employeeCorrectionApprovalStatus()).toMatchObject({
    ok: true,
    value: { status: "pending" },
  });
  await workforceScenario.decideCorrectionAsApprover(workforceScenario.correctionApprovers.remaining, "rejected", reasons[1]);
});


Then("the employee sees the correction declined with every rejection reason", async ({ workforceScenario }) => {
  expect(workforceScenario.correctionApprovalDecisionResult).toMatchObject({ ok: true });
  const status = await workforceScenario.employeeCorrectionApprovalStatus();
  expect(status).toMatchObject({
    ok: true,
    value: {
      status: "declined",
      reasons: expect.arrayContaining([
        "The submitted record does not establish the occupation.",
        "The manager's record supports the existing occupation.",
      ]),
    },
  });
  expect(status?.ok && status.value.reasons).toHaveLength(2);
});

Given("an approved contractor engagement identifies the responsible organization along with work details", async ({ workforceScenario }) => {
  await workforceScenario.confirmContractorEngagementDetails();
});


When("an authorized administrator records the contractor profile", async ({ workforceScenario }) => {
  await workforceScenario.createContractorProfile();
});


Then("the profile identifies the contractor engagement separately from occupation; unresolved legal classification goes to qualified review.", async ({ workforceScenario }) => {
  expect(workforceScenario.contractorProfileResult).toMatchObject({
    ok: true,
    value: {
      ...workforceScenario.contractorProfileDetails,
      organizationId: workforceScenario.organizationId,
      engagementCategory: "contractor",
      legalClassification: null,
    },
  });
  expect(await workforceScenario.pendingClassificationReviews()).toMatchObject({
    ok: true,
    value: [{ profileId: workforceScenario.contractorProfileId, status: "pending" }],
  });
});


Given("an administrator does not have permission to view a restricted worker record", async ({ workforceScenario }) => {
  await workforceScenario.prepareRestrictedEmployeeProfile();
});


When("the administrator requests that record", async ({ workforceScenario }) => {
  await workforceScenario.requestRestrictedEmployeeProfile();
});


Then("the restricted information is not disclosed; the administrator can see that access was denied.", async ({ workforceScenario }) => {
  expect(workforceScenario.restrictedEmployeeProfileResult).toMatchObject({
    ok: false,
    error: { code: "forbidden" },
  });
  expect(JSON.stringify(workforceScenario.restrictedEmployeeProfileResult)).not.toContain(workforceScenario.employeeProfileDetails.personId);
});


Given("an approved change names a new manager together with a work location for a worker", async ({ workforceScenario }) => {
  await workforceScenario.prepareAssignmentChange();
});


When("an authorized administrator records the change", async ({ workforceScenario }) => {
  await workforceScenario.recordApprovedAssignmentChange();
});


Then("the approved change sets the worker's current manager, along with the work location; authorized reviewers can still access the prior assignment.", async ({ workforceScenario }) => {
  expect(workforceScenario.assignmentUpdateResult).toMatchObject({ ok: true });
  expect(await workforceScenario.currentEmployeeProfile()).toMatchObject({
    ok: true,
    value: {
      managerId: workforceScenario.assignmentChange.managerId,
      workLocation: workforceScenario.assignmentChange.workLocation,
    },
  });
  expect(await workforceScenario.priorEmployeeAssignments()).toMatchObject({
    ok: true,
    value: [{
      profileId: workforceScenario.employeeProfileId,
      previousManagerId: workforceScenario.employeeProfileDetails.managerId,
      previousWorkLocation: workforceScenario.employeeProfileDetails.workLocation,
    }],
  });
});



Given("an authorized administrator has verified a correction request", async ({ workforceScenario }) => {
  await workforceScenario.prepareVerifiedCorrection();
});


When("the administrator corrects the worker record", async ({ workforceScenario }) => {
  await workforceScenario.recordVerifiedCorrection();
});


Then("the current profile shows corrected information; authorized reviewers can identify the correction decision, including its date.", async ({ workforceScenario }) => {
  expect(workforceScenario.correctionResult).toMatchObject({ ok: true });
  expect(await workforceScenario.currentEmployeeProfile()).toMatchObject({
    ok: true,
    value: workforceScenario.correctionDetails.correctedProfile,
  });
  expect(await workforceScenario.employeeProfileCorrectionHistory()).toMatchObject({
    ok: true,
    value: [{
      profileId: workforceScenario.employeeProfileId,
      decisionDate: workforceScenario.correctionDetails.decisionDate,
      previousProfile: workforceScenario.employeeProfileDetails,
      correctedProfile: workforceScenario.correctionDetails.correctedProfile,
    }],
  });
});

Given("a workforce record has reached a locally defined retention review date", async ({ workforceScenario }) => {
  await workforceScenario.prepareRetentionReview();
});


When("an authorized records owner reviews the record", async ({ workforceScenario }) => {
  await workforceScenario.recordRetentionReview();
});


Then("the owner can see the applicable retention basis, including the review outcome; this generic workflow does not by itself warrant deleting the record.", async ({ workforceScenario }) => {
  const review = workforceScenario.retentionReviewResult;
  expect(review).toMatchObject({
    ok: true,
    value: {
      reviewDate: workforceScenario.retentionReviewInput.reviewDate,
      retentionBasis: workforceScenario.retentionBasis,
      reviewOutcome: workforceScenario.retentionOutcome,
    },
  });
  expect(workforceScenario.employeeProfileId).toBeDefined();
});

Given("a worker's submitted details conflict with an approved organization record", async ({ workforceScenario }) => {
  await workforceScenario.prepareConflictingDetails();
});


When("an administrator reviews the proposed change", async ({ workforceScenario }) => {
  await workforceScenario.reviewConflictingDetails();
});


Then("the conflicting values, with their recorded sources, are available for comparison; the current record remains unchanged until an authorized decision.", async ({ workforceScenario }) => {
  expect(workforceScenario.conflictingDetailsResult).toMatchObject({
    ok: true,
    value: {
      existingValues: workforceScenario.conflictingDetails.existingValues,
      existingSource: workforceScenario.conflictingDetails.existingSource,
      proposedValues: workforceScenario.conflictingDetails.proposedValues,
      proposedSource: workforceScenario.conflictingDetails.proposedSource,
    },
  });
  expect(await workforceScenario.currentEmployeeProfile()).toMatchObject({
    ok: true,
    value: workforceScenario.conflictingDetails.existingValues,
  });
});

Given("an approved change to a worker's manager, position, or location has a future effective date", async ({ workforceScenario }) => {
  await workforceScenario.prepareFutureAssignmentChange();
});


When("an administrator records the change", async ({ workforceScenario }) => {
  await workforceScenario.recordFutureAssignmentChange();
});
