import { expect } from "@playwright/test";
import { Given, When, Then } from "../../support/fixtures";

Given("an employee has submitted an occupation correction under an all-of policy using a reusable one-of group with two approvers", async ({ workforceScenario }) => {
  await workforceScenario.prepareNestedApprovalCorrection();
  await workforceScenario.submitNestedApprovalCorrection();
});



When("the first approver in the one-of group approves with reason {string}", async ({ workforceScenario }, reason: string) => {
  await workforceScenario.decideCorrectionAsApprover(workforceScenario.correctionApprovers.first, "approved", reason);
});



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
  expect(await workforceScenario.employeeCorrectionApprovalStatus()).toMatchObject({
    ok: true,
    value: {
      status: "declined",
      reasons: [
        "The submitted record does not establish the occupation.",
        "The manager's record supports the existing occupation.",
      ],
    },
  });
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

