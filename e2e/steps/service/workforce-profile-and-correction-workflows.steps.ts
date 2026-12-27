import { randomUUID } from 'node:crypto';
import { expect } from "@playwright/test";
import { Given, When, Then } from "../../support/fixtures";

Given("an authorized administrator has confirmed the organization's details, including its position", async ({ workforceScenario }) => {
  await workforceScenario.confirmOrganizationDetails();
});


When("the administrator records the organization unit together with the position", async ({ workforceScenario }) => {
  await workforceScenario.recordOrganizationUnitWithPosition();
});


Then("the organization unit is available for workforce assignment.", async ({ workforceScenario }) => {
  expect(workforceScenario.result, `The organization structure command failed: ${JSON.stringify(workforceScenario.result)}`).toMatchObject({ ok: true });
  expect(await workforceScenario.organizationStructure()).toMatchObject({
    ok: true,
    value: { organizationUnits: [{ name: workforceScenario.organizationUnitName }] },
  });
});


Then("the position is available for workforce assignment.", async ({ workforceScenario }) => {
  expect(workforceScenario.result).toMatchObject({ ok: true });
  expect(await workforceScenario.organizationStructure()).toMatchObject({
    ok: true,
    value: { positions: [{ name: workforceScenario.positionName }] },
  });
});


Then("the administrator names an owner for each record's future updates.", async ({ workforceScenario }) => {
  expect(await workforceScenario.organizationStructure()).toMatchObject({
    ok: true,
    value: {
      organizationUnits: [{ updateOwnerName: workforceScenario.organizationUnitOwner }],
      positions: [{ updateOwnerName: workforceScenario.positionOwner }],
    },
  });
});

Given("an employee engagement has approved identity details plus work details", async ({ workforceScenario }) => {
  await workforceScenario.confirmEmployeeEngagementDetails();
});


When("an authorized administrator creates the workforce profile", async ({ workforceScenario }) => {
  await workforceScenario.createEmployeeProfile();
});


Then("the profile records the person's role, organization, manager, plus known work location; engagement category remains distinct from occupation or job title.", async ({ workforceScenario }) => {
  expect(workforceScenario.organizationId).toBeDefined();
  expect(workforceScenario.result).toMatchObject({
    ok: true,
    value: {
      ...workforceScenario.employeeProfileDetails,
      organizationId: workforceScenario.organizationId,
    },
  });
});


Given("an authorized administrator has created an employee profile", async ({ workforceScenario }) => {
  await workforceScenario.prepareEmployeeAccountLink();
});


Given("the target Wyatt account is not linked to a profile in this organization", async ({ workforceScenario }) => {
  workforceScenario.confirmEmployeeAccountIsUnlinked();
});


When("the administrator explicitly links that account to the employee profile", async ({ workforceScenario }) => {
  await workforceScenario.linkEmployeeAccountToProfile();
});


Then("the administrator can confirm the account is linked to the employee profile", async ({ workforceScenario }) => {
  expect(workforceScenario.employeeAccountLinkResult).toMatchObject({
    ok: true,
    value: {
      employeeProfileId: workforceScenario.employeeProfileId,
      employeePrincipalId: workforceScenario.employeeAccountPrincipalId,
    },
  });
});


Then("the link records which administrator created it and when", async ({ workforceScenario }) => {
  expect(workforceScenario.employeeAccountLinkResult).toMatchObject({
    ok: true,
    value: {
      linkedByPrincipalId: workforceScenario.accountLinkAdministratorPrincipalId,
      linkedAt: workforceScenario.accountLinkCreatedAt,
    },
  });
});

Given("an administrator has explicitly linked the employee's Wyatt account to an active workforce profile", async ({ workforceScenario }) => {
  await workforceScenario.prepareOwnEmployeeProfile();
});


When("the employee reviews their own profile", async ({ workforceScenario }) => {
  await workforceScenario.reviewOwnEmployeeProfile();
});


Then("the employee can review their role, known work location, engagement category, occupation, and job title to identify details that need correction", async ({ workforceScenario }) => {
  expect(workforceScenario.employeeOwnProfileResult).toMatchObject({
    ok: true,
    value: {
      role: workforceScenario.employeeProfileDetails.role,
      workLocation: workforceScenario.employeeProfileDetails.workLocation,
      engagementCategory: workforceScenario.employeeProfileDetails.engagementCategory,
      occupation: workforceScenario.employeeProfileDetails.occupation,
      jobTitle: workforceScenario.employeeProfileDetails.jobTitle,
    },
  });
});


Then("internal profile and manager identifiers are not disclosed", async ({ workforceScenario }) => {
  const result = workforceScenario.employeeOwnProfileResult;
  expect(result).toMatchObject({ ok: true });
  if (!result?.ok) throw new Error("Expected the employee's own profile to be readable");
  expect(Object.keys(result.value as object).sort()).toEqual([
    "engagementCategory",
    "jobTitle",
    "occupation",
    "role",
    "workLocation",
  ]);
});


Given("an employee believes a personal detail in the workforce profile is inaccurate", async ({ workforceScenario }) => {
  await workforceScenario.prepareOwnProfileCorrectionRequest();
});


When("the employee submits a correction request with the accurate detail", async ({ workforceScenario }) => {
  await workforceScenario.submitOwnProfileCorrectionRequest();
});


Then("the request is available for review by an authorized record owner; the employee can see that it is awaiting a decision.", async ({ workforceScenario }) => {
  expect(workforceScenario.ownProfileCorrectionRequestResult).toMatchObject({
    ok: true,
    value: {
      field: "occupation",
      proposedValue: "Human Resources Consultant",
      status: "pending",
    },
  });
  expect(await workforceScenario.pendingOwnProfileCorrectionRequestsForRecordOwner()).toMatchObject({
    ok: true,
    value: [{
      field: "occupation",
      proposedValue: "Human Resources Consultant",
      status: "pending",
    }],
  });
});

Given("an employee has submitted an occupation correction request", async ({ workforceScenario }) => {
  await workforceScenario.prepareOwnProfileCorrectionRequest();
  await workforceScenario.submitOwnProfileCorrectionRequest();
});


When("an authorized record owner approves the request because the supporting record confirms the value", async ({ workforceScenario }) => {
  await workforceScenario.approveOwnProfileCorrectionRequest("The supporting record confirms the value.");
});


Then("the employee can see that their occupation correction was accepted as {string} with decision reason {string}", async ({ workforceScenario }, acceptedValue: string, reason: string) => {
  expect(workforceScenario.employeeCorrectionOutcomeResult).toMatchObject({
    ok: true,
    value: { field: "occupation", proposedValue: acceptedValue, status: "corrected", reasons: [reason] },
  });
});


Then("the authorized record owner can see the accepted decision and its reason.", async ({ workforceScenario }) => {
  expect(workforceScenario.employeeCorrectionDecisionResult).toMatchObject({
    ok: true,
    value: { outcome: "corrected", reasons: ["The supporting record confirms the value."] },
  });
});

When("an authorized record owner declines the request because the supporting record does not confirm the value", async ({ workforceScenario }) => {
  await workforceScenario.declineOwnProfileCorrectionRequest("The supporting record does not confirm the value.");
});


Then("the employee can see that their occupation correction was declined", async ({ workforceScenario }) => {
  expect(workforceScenario.employeeCorrectionOutcomeResult).toMatchObject({
    ok: true,
    value: { field: "occupation", status: "declined" },
  });
});

Then("the employee can see the declined decision reason {string}", async ({ workforceScenario }, reason: string) => {
  expect(workforceScenario.employeeCorrectionOutcomeResult).toMatchObject({
    ok: true,
    value: { reasons: [reason] },
  });
});



Then("the employee's occupation remains {string}", async ({ workforceScenario }, occupation: string) => {
  await workforceScenario.reviewOwnEmployeeProfile();
  expect(workforceScenario.employeeOwnProfileResult).toMatchObject({
    ok: true,
    value: { occupation },
  });
});


Then("the authorized record owner can see the declined decision and its reason.", async ({ workforceScenario }) => {
  expect(workforceScenario.employeeCorrectionDecisionResult).toMatchObject({
    ok: true,
    value: { outcome: "declined", reasons: ["The supporting record does not confirm the value."] },
  });
});

Given("an employee has submitted an occupation correction under an all-of policy using a reusable one-of group with two approvers", async ({ workforceScenario }) => {
  await workforceScenario.prepareNestedApprovalCorrection();
  await workforceScenario.submitNestedApprovalCorrection();
});


When("the first approver in the one-of group approves with reason {string}", async ({ workforceScenario }, reason: string) => {
  await workforceScenario.decideCorrectionAsApprover(workforceScenario.correctionApprovers.first, "approved", reason);
});
