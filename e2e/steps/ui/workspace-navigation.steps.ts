import { expect } from '@playwright/test';
import { Given, When, Then } from '../../support/fixtures';
import { configuredWebBaseURL } from './dashboard-widget-step-helpers.ts';

// workspace-navigation.feature

Given("my verified employee account has dashboard access in {string} without administrator access", async ({ page, authScenario, dashboardAcceptanceScenario }, arg1: string) => {
  expect(arg1).toBe("Harbor Works");
  await dashboardAcceptanceScenario.signIn(page, authScenario, "employee");
});

Given("I have no active session or pending invitation", async ({ page, authScenario }) => {
  await authScenario.signOut();
  await expect(page.getByRole("heading", { name: "My dashboard", exact: true })).toHaveCount(0);
});

When("I visit the {string} dashboard and follow its sign-in link", async ({ page, dashboardAcceptanceScenario }, arg1: string) => {
  expect(arg1).toBe("Harbor Works");
  await page.goto(dashboardAcceptanceScenario.url);
  await page.getByRole("link", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/login(?:\?|$)/);
});

When("I finish signing in with my employee account", async ({ authScenario }) => {
  await authScenario.completeWorkspaceProviderSignIn();
});

Given("I am reviewing an assigned equipment request in {string} as a non-administrator", async ({ page, authScenario, dashboardAcceptanceScenario }, arg1: string) => {
  expect(arg1).toBe("Harbor Works");
  await dashboardAcceptanceScenario.signIn(page, authScenario, "equipment-reviewer");
  await dashboardAcceptanceScenario.seedAssignedEquipmentRequest(arg1, "laptop", dashboardAcceptanceScenario.actor!.principal.id);
  await page.reload();
  await page.getByRole("link", { name: "1 × laptop", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Equipment request details", exact: true })).toBeVisible();
});

When("I follow {string} from the request details", async ({ page }, arg1: string) => {
  await page.getByRole("link", { name: arg1, exact: true }).click();
});

Then("I return to my {string} dashboard with the equipment queue in view", async ({ page }, arg1: string) => {
  expect(arg1).toBe("Harbor Works");
  await expect(page).toHaveURL(/\/dashboard(?:\?|$)/);
  await expect(page.getByRole("heading", { name: "Equipment approval queue", exact: true })).toBeVisible();
});

Then("the request is still awaiting my review", async ({ page }) => {
  await expect(page.getByRole("link", { name: "1 × laptop", exact: true })).toBeVisible();
  await expect(page.getByText("Awaiting approval", { exact: true })).toBeVisible();
});

Then("I have no access to workspace role management", async ({ page, dashboardAcceptanceScenario }) => {
  await page.goto(new URL("/settings/workspace-roles", dashboardAcceptanceScenario.url).toString());
  await expect(page.getByRole("heading", { name: "Workspace roles unavailable", exact: true })).toBeVisible();
});

Given("I am the initial administrator viewing the {string} overview", async ({ page, authScenario, dashboardAcceptanceScenario }, arg1: string) => {
  expect(arg1).toBe("Harbor Works");
  await dashboardAcceptanceScenario.signInAsInitialAdministrator(page, authScenario, arg1);
});

When("I follow {string} from the overview", async ({ page }, arg1: string) => {
  await page.getByRole("link", { name: arg1, exact: true }).click();
});

Then("I see active role assignments for {string}", async ({ page }, arg1: string) => {
  expect(arg1).toBe("Harbor Works");
  await expect(page.getByRole("heading", { name: "Workspace roles", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Active assignments", exact: true })).toBeVisible();
});

When("I follow {string} from workspace roles", async ({ page }, arg1: string) => {
  await page.getByRole("navigation", { name: "Workspace navigation" }).getByRole("link", { name: arg1, exact: true }).click();
});

When("I follow {string} from my administrator dashboard", async ({ page }, arg1: string) => {
  await page.getByRole("link", { name: arg1, exact: true }).click();
});

Then("I see the {string} overview with its jurisdiction and dashboard link", async ({ page }, arg1: string) => {
  await expect(page.getByRole("heading", { name: arg1, exact: true })).toBeVisible();
  await expect(page.getByText("Ontario, Canada", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Open dashboard", exact: true })).toBeVisible();
});

Given("my current account has no access to {string}", async ({ page, authScenario, dashboardAcceptanceScenario }, arg1: string) => {
  expect(arg1).toBe("Harbor Works");
  await dashboardAcceptanceScenario.signIn(page, authScenario, "employee");
  await authScenario.signOut();
  await page.goto(new URL("/", process.env.BETTER_AUTH_URL ?? "http://localhost:3000").toString());
  await authScenario.useFreshProviderPersona();
  await authScenario.signUpWithProvider("development-github");
});

When("I follow a saved {string} dashboard link", async ({ page, dashboardAcceptanceScenario }, arg1: string) => {
  expect(arg1).toBe("Harbor Works");
  await page.goto(dashboardAcceptanceScenario.url);
  await expect(page.getByRole("heading", { name: "Workspace access unavailable", exact: true })).toBeVisible();
});

Then("I see that access is unavailable without any workspace records or counts", async ({ page }) => {
  await expect(page.getByText("Wyatt could not verify your access to this dashboard.", { exact: true })).toBeVisible();
  await expect(page.getByText("Harbor Works", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "My work profile", exact: true })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Equipment approval queue", exact: true })).toHaveCount(0);
});

Then("I can switch accounts from the access message", async ({ page }) => {
  await expect(page.getByRole("button", { name: "Switch account", exact: true })).toBeVisible();
});

When("I sign in with a verified employee account linked to {string}", async ({ page, authScenario }, arg1: string) => {
  expect(arg1).toBe("Harbor Works");
  await page.getByRole("button", { name: "Switch account", exact: true }).click();
  await expect(page).toHaveURL(/\/login(?:\?|$)/);
  await authScenario.restorePrimaryProviderPersona();
  await authScenario.completeWorkspaceProviderSignIn();
});

Then("I reach that employee's {string} dashboard", async ({ page }, arg1: string) => {
  expect(arg1).toBe("Harbor Works");
  await expect(page.getByRole("heading", { name: "My dashboard", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "My work profile", exact: true })).toBeVisible();
});

Given("I have a valid unused contractor invitation for {string}", async ({ authScenario, contractorInvitationScenario }, arg1: string) => {
  expect(arg1).toBe("Harbor Works");
  await contractorInvitationScenario.prepareValidInvitation(authScenario.getMatchingVerifiedProviderEmail());
});

When("I follow the invitation and sign in with its matching verified email", async ({ page, authScenario, contractorInvitationScenario }) => {
  await page.goto(contractorInvitationScenario.getPreparedInvitationLink());
  await authScenario.authenticateWithProviderFromCurrentWorkspace();
  await contractorInvitationScenario.waitForInvitedMembership(authScenario.getProviderUserId());
  await page.reload();
});

Then("I reach the invited contractor onboarding in {string}", async ({ page }, arg1: string) => {
  expect(arg1).toBe("Harbor Works");
  await expect(page.getByRole("heading", { name: "Contractor onboarding", exact: true })).toBeVisible();
});

When("I follow {string} from contractor onboarding", async ({ page }, arg1: string) => {
  await page.getByRole("link", { name: arg1, exact: true }).click();
});

Then("I see my engagement in {string} without administrator actions", async ({ page }, arg1: string) => {
  expect(arg1).toBe("Harbor Works");
  await expect(page.getByRole("heading", { name: "My dashboard", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Contractor onboarding", exact: true })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Dashboard navigation" }).getByRole("link", { name: "Workspace roles", exact: true })).toHaveCount(0);
});

Then("I can return to that engagement through {string}", async ({ page }, arg1: string) => {
  await page.getByRole("navigation", { name: "Dashboard navigation" }).getByRole("link", { name: arg1, exact: true }).click();
  await expect(page.getByRole("heading", { name: "Contractor onboarding", exact: true })).toBeVisible();
});

Given("I am using the line manager test account on the sample dashboard", async ({ page }) => {
  const origin = new URL(configuredWebBaseURL());
  origin.hostname = "localhost";
  await page.goto(new URL("/login", origin).toString());
  await page.getByRole("button", { name: "Line manager", exact: true }).click();
  await expect(page.getByText("Role: Line manager", { exact: true })).toBeVisible();
});

When("I follow {string} using the keyboard", async ({ page }, arg1: string) => {
  const link = page.getByRole("navigation", { name: "Dashboard navigation" }).getByRole("link", { name: arg1, exact: true });
  await link.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#sample-work$/);
});

Then("I can tell that the listed requests are examples", async ({ page }) => {
  await expect(page.getByText("Sample data", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Sample work", exact: true })).toBeVisible();
});

Then("the preview offers no action that changes a live request", async ({ page }) => {
  const sampleWork = page.locator("#sample-work");
  await expect(sampleWork.getByRole("button")).toHaveCount(0);
  await expect(sampleWork.getByRole("link")).toHaveCount(0);
});

When("I follow the time-off demo link from the preview", async ({ page }) => {
  await page.getByRole("link", { name: "Time-off demo", exact: true }).click();
  await expect(page.getByRole("region", { name: "Harbor Works demo" })).toBeVisible();
});

Then("I can submit a sample request and switch to the manager view", async ({ page }) => {
  await page.getByRole("button", { name: "Submit sample request", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Awaiting review");
  await page.getByRole("button", { name: "Switch to manager view", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Team time-off requests", exact: true })).toBeVisible();
});
