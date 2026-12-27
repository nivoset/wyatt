import { expect } from '@playwright/test';
import { Given, When, Then } from '../../support/fixtures';

// JOB-001 acceptance steps are implemented in leave-acceptance.steps.ts.

// JOB-001–003 acceptance steps are implemented in leave-acceptance.steps.ts.

// paperwork.feature

// equipment-and-access.feature

Given("I am the initial administrator of {string}", async ({ page, authScenario, dashboardAcceptanceScenario }, arg1: string) => {
  await dashboardAcceptanceScenario.signInAsInitialAdministrator(page, authScenario, arg1);
});

Given("two linked workforce accounts named {string} belong to different teams", async ({}, arg1: string) => {
  // Step: And two linked workforce accounts named "Alex Lee" belong to different teams
  // From: e2e/features/pages/equipment-and-access.feature:30:5
  throw new Error("Needs implementation");
});

Given("I know the intended reviewer works in {string} but do not know their account ID", async ({}, arg1: string) => {
  // Step: And I know the intended reviewer works in "Field Operations" but do not know their account ID
  // From: e2e/features/pages/equipment-and-access.feature:31:5
  throw new Error("Needs implementation");
});

When("I look up {string} in workspace role settings", async ({}, arg1: string) => {
  // Step: When I look up "Alex Lee" in workspace role settings
  // From: e2e/features/pages/equipment-and-access.feature:32:5
  throw new Error("Needs implementation");
});

Then("I can distinguish the linked accounts by team without seeing accounts from another workspace", async ({}) => {
  // Step: Then I can distinguish the linked accounts by team without seeing accounts from another workspace
  // From: e2e/features/pages/equipment-and-access.feature:33:5
  throw new Error("Needs implementation");
});

When("I grant the equipment reviewer role to {string} in {string}", async ({}, arg1: string, arg2: string) => {
  // Step: When I grant the equipment reviewer role to "Alex Lee" in "Field Operations"
  // From: e2e/features/pages/equipment-and-access.feature:34:5
  throw new Error("Needs implementation");
});

Then("I see the active grant for that account alone after reopening workspace roles", async ({}) => {
  // Step: Then I see the active grant for that account alone after reopening workspace roles
  // From: e2e/features/pages/equipment-and-access.feature:35:5
  throw new Error("Needs implementation");
});

Given("the member {string} has the equipment reviewer role in {string}", async ({ dashboardAcceptanceScenario }, arg1: string, arg2: string) => {
  expect(arg2).toBe("Harbor Works");
  await dashboardAcceptanceScenario.seedLinkedRoleMember(arg1);
  await dashboardAcceptanceScenario.grantRoleToMember(arg1, "equipment-reviewer");
});

Given("another linked member holds the same equipment reviewer role", async ({ dashboardAcceptanceScenario }) => {
  const other = "other-reviewer@example.test";
  await dashboardAcceptanceScenario.seedLinkedRoleMember(other);
  await dashboardAcceptanceScenario.grantRoleToMember(other, "equipment-reviewer");
});

Given("{string} also holds the employee role", async ({ dashboardAcceptanceScenario }, arg1: string) => {
  await dashboardAcceptanceScenario.grantRoleToMember(arg1, "employee");
});

When("I revoke the equipment reviewer role from {string}", async ({ page, dashboardAcceptanceScenario }, arg1: string) => {
  await page.goto(new URL("/settings/workspace-roles", dashboardAcceptanceScenario.url).toString());
  const submitted = page.waitForURL((url) => url.searchParams.get("status") === "revoked");
  await page.getByRole("button", { name: `Revoke Equipment reviewer from ${arg1}`, exact: true }).click();
  await submitted;
  await page.reload();
});

Then("I receive confirmation that the equipment reviewer role was revoked", async ({ page }) => {
  await expect(page.getByRole("status")).toHaveText("Role revoked.");
});

Then("that member no longer has the equipment reviewer role in {string}", async ({ page, dashboardAcceptanceScenario }, arg1: string) => {
  expect(arg1).toBe("Harbor Works");
  expect(await dashboardAcceptanceScenario.memberHasRole("reviewer@example.test", "equipment-reviewer")).toBe(false);
  await expect(page.getByRole("button", { name: "Revoke Equipment reviewer from reviewer@example.test", exact: true })).toHaveCount(0);
});

Then("the other member retains the equipment reviewer role", async ({ dashboardAcceptanceScenario }) => {
  expect(await dashboardAcceptanceScenario.memberHasRole("other-reviewer@example.test", "equipment-reviewer")).toBe(true);
});

Then("the employee role for {string} remains active", async ({ dashboardAcceptanceScenario }, arg1: string) => {
  expect(await dashboardAcceptanceScenario.memberHasRole(arg1, "employee")).toBe(true);
});
