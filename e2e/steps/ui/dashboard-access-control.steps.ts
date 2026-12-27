import { expect } from '@playwright/test';
import { Given, When, Then } from '../../support/fixtures';

import { widgetId, widgetPermission } from './dashboard-widget-step-helpers.ts';

Given("my personal dashboard shows {string} and {string}", async ({ page, dashboardAcceptanceScenario }, arg1: string, arg2: string) => {
  if (!dashboardAcceptanceScenario.actor?.principal.permissions.includes("procurement.request.read_assigned")) {
    await dashboardAcceptanceScenario.grantRole("equipment-reviewer");
  }
  await dashboardAcceptanceScenario.setPersonalLayout([widgetId(arg1), widgetId(arg2)]);
  await page.reload();
  // Step: Given my personal dashboard shows "Equipment approval queue" and "My time off"
  // From: e2e/features/pages/customizable-dashboard.feature:41:7
});

Given("I lose only my equipment review access", async ({ dashboardAcceptanceScenario }) => {
  await dashboardAcceptanceScenario.revokeRole("equipment-reviewer");
  // Step: And I lose only my equipment review access
  // From: e2e/features/pages/customizable-dashboard.feature:42:7
});

When("I reopen my dashboard", async ({ page }) => {
  await page.reload();
  // Step: When I reopen my dashboard
  // From: e2e/features/pages/customizable-dashboard.feature:43:7
});

Then("I still see {string}", async ({ page }, arg1: string) => {
  await expect(page.getByRole("heading", { name: arg1, exact: true })).toBeVisible();
  // Step: Then I still see "My time off"
  // From: e2e/features/pages/customizable-dashboard.feature:44:7
});

Then("I see neither {string} nor its requests or pending count", async ({ page }, arg1: string) => {
  await expect(page.getByRole("heading", { name: arg1, exact: true })).toHaveCount(0);
  await expect(page.getByText(/pending(?: requests)?\s*[:(]?\s*\d+/i)).toHaveCount(0);
  // Step: And I see neither "Equipment approval queue" nor its requests or pending count
  // From: e2e/features/pages/customizable-dashboard.feature:45:7
});

Given("I can read equipment requests assigned to me", async ({ page, dashboardAcceptanceScenario }) => {
  if (!dashboardAcceptanceScenario.actor?.principal.permissions.includes("procurement.request.read_assigned")) {
    await dashboardAcceptanceScenario.grantRole("equipment-reviewer");
  }
  await dashboardAcceptanceScenario.setPersonalLayout([widgetId("My work profile")]);
  await page.reload();
});

Given("the only pending requests in {string} are a laptop assigned to me and a monitor assigned to Jo", async ({ dashboardAcceptanceScenario }, arg1: string) => {
  if (arg1 !== "Harbor Works") throw new Error(`Unsupported equipment request workspace: ${arg1}`);
  const actor = dashboardAcceptanceScenario.actor;
  if (!actor) throw new Error("The dashboard account has not been provisioned");
  await dashboardAcceptanceScenario.seedAssignedEquipmentRequest(arg1, "laptop", actor.principal.id);
  await dashboardAcceptanceScenario.seedAssignedEquipmentRequest(arg1, "monitor", dashboardAcceptanceScenario.peer().id);
});

Given("a phone request is assigned to me in another workspace", async ({ dashboardAcceptanceScenario }) => {
  const actor = dashboardAcceptanceScenario.actor;
  if (!actor) throw new Error("The dashboard account has not been provisioned");
  await dashboardAcceptanceScenario.createWorkspace("Pine Studio");
  await dashboardAcceptanceScenario.seedAssignedEquipmentRequest("Pine Studio", "phone", actor.principal.id);
});

Then("the queue shows one pending request for the laptop", async ({ page }) => {
  await expect(page.getByText("1 × laptop", { exact: true })).toBeVisible();
  await expect(page.getByText("Awaiting approval", { exact: true })).toHaveCount(1);
});

Then("neither the monitor nor the phone appears", async ({ page }) => {
  await expect(page.getByText(/monitor|phone/i)).toHaveCount(0);
});

Given("{string} is available to add and absent from the workspace default", async ({ page, dashboardAcceptanceScenario }, arg1: string) => {
  await dashboardAcceptanceScenario.setWorkspaceDefault([widgetId("My work profile")]);
  await dashboardAcceptanceScenario.setPersonalLayout([widgetId("My work profile")]);
  await page.reload();
  await expect(page.getByRole("button", { name: `Add ${arg1}`, exact: true })).toBeVisible();
});

When("I sign out and return to {string} with the same account", async ({ page, authScenario, dashboardAcceptanceScenario }, arg1: string) => {
  const authOrigin = process.env.WYATT_E2E_AUTH_URL ?? process.env.BETTER_AUTH_URL ?? "http://localhost:3000";
  await page.goto(new URL("/settings/connected-accounts", authOrigin).toString());
  await authScenario.signOut();
  await authScenario.signIn("development-github");
  await dashboardAcceptanceScenario.open(page);
});

Then("my dashboard still shows {string}", async ({ page }, arg1: string) => {
  await expect(page.getByRole("heading", { name: arg1, exact: true })).toBeVisible();
});

Given("my dashboard inherits {string} and {string} from the default", async ({ page, dashboardAcceptanceScenario }, arg1: string, arg2: string) => {
  await dashboardAcceptanceScenario.setWorkspaceDefault([widgetId(arg1), widgetId(arg2)]);
  await page.reload();
  // Step: Given my dashboard inherits "My time off" and "My work profile" from the default
  // From: e2e/features/pages/customizable-dashboard.feature:67:7
});

When("I remove {string}", async ({ page }, arg1: string) => {
  await page.getByRole("button", { name: `Remove ${arg1}`, exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Dashboard updated.");
  // Step: When I remove "My time off"
  // From: e2e/features/pages/customizable-dashboard.feature:68:7
});

Then("I see {string} without {string}", async ({ page }, arg1: string, arg2: string) => {
  await expect(page.getByRole("heading", { name: arg1, exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: arg2, exact: true })).toHaveCount(0);
  // Step: Then I see "My work profile" without "My time off"
  // From: e2e/features/pages/customizable-dashboard.feature:70:7
});

Then("{string} is available to add again", async ({ page }, arg1: string) => {
  await expect(page.getByRole("button", { name: `Add ${arg1}`, exact: true })).toBeVisible();
  // Step: And "My time off" is available to add again
  // From: e2e/features/pages/customizable-dashboard.feature:71:7
});

Given("{string} shows my only request for April 12 and 13, 2027 as pending review", async ({ page, dashboardAcceptanceScenario }, arg1: string) => {
  if (arg1 !== "My time off") throw new Error(`Unsupported time-off widget: ${arg1}`);
  await dashboardAcceptanceScenario.seedTimeAwayRequest("2027-04-12", "2027-04-13");
  await dashboardAcceptanceScenario.setPersonalLayout([widgetId(arg1)]);
  await page.reload();
  const requests = page.getByRole("list", { name: "My time-off requests" });
  await expect(requests.getByText("2027-04-12", { exact: true })).toBeVisible();
  await expect(requests.getByText("2027-04-13", { exact: true })).toBeVisible();
  await expect(requests.getByText("Pending review", { exact: true })).toBeVisible();
});

When("I add {string} again", async ({ page }, arg1: string) => {
  await page.getByRole("button", { name: `Add ${arg1}`, exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Dashboard updated.");
});

Then("I see the same request for April 12 and 13, 2027 still pending review", async ({ page }) => {
  const requests = page.getByRole("list", { name: "My time-off requests" });
  await expect(requests.getByText("2027-04-12", { exact: true })).toBeVisible();
  await expect(requests.getByText("2027-04-13", { exact: true })).toBeVisible();
  await expect(requests.getByText("Pending review", { exact: true })).toBeVisible();
});

Then("there are no additional requests", async ({ page }) => {
  await expect(page.getByRole("list", { name: "My time-off requests" }).getByRole("listitem")).toHaveCount(1);
});

Given("Jo and I both inherit the default widget {string}", async ({ page, dashboardAcceptanceScenario }, arg1: string) => {
  await dashboardAcceptanceScenario.setWorkspaceDefault([widgetId(arg1)]);
  await page.reload();
  // Peer inheritance is checked by the following isolation assertion against the persisted layout service.
});

When("I remove {string} from my dashboard", async ({ page }, arg1: string) => {
  await page.getByRole("button", { name: `Remove ${arg1}`, exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Dashboard updated.");
});

Then("Jo still sees {string} on reopening the dashboard", async ({ dashboardAcceptanceScenario }, arg1: string) => {
  const { actor, wyatt } = dashboardAcceptanceScenario;
  if (!actor || !wyatt) throw new Error("The dashboard account has not been provisioned");
  const peer = await wyatt.modules.access.getMyDashboardLayout({ ...actor, principal: dashboardAcceptanceScenario.peer() }, {});
  expect(peer).toEqual({ ok: true, value: { widgetIds: [widgetId(arg1)], personalized: false, configured: true } });
});

Then("{string} remains in the workspace default", async ({ dashboardAcceptanceScenario }, arg1: string) => {
  const { actor, wyatt } = dashboardAcceptanceScenario;
  if (!actor || !wyatt) throw new Error("The dashboard account has not been provisioned");
  const peer = await wyatt.modules.access.getMyDashboardLayout({ ...actor, principal: dashboardAcceptanceScenario.peer() }, {});
  expect(peer).toEqual({ ok: true, value: { widgetIds: [widgetId(arg1)], personalized: false, configured: true } });
});

Given("my dashboards in {string} and {string} both show {string}", async ({ page, dashboardAcceptanceScenario }, arg1: string, arg2: string, arg3: string) => {
  if (arg1 !== "Harbor Works" || arg2 !== "Pine Studio") throw new Error("Unsupported dashboard workspace pair");
  await dashboardAcceptanceScenario.setWorkspaceDefault([widgetId(arg3)]);
  await dashboardAcceptanceScenario.createWorkspaceForCurrentUser(arg2);
  await dashboardAcceptanceScenario.setWorkspaceDefaultIn(arg2, [widgetId(arg3)]);
  await dashboardAcceptanceScenario.openWorkspace(page, arg1);
});

Given("my personal layout contains only {string}", async ({ page, dashboardAcceptanceScenario }, arg1: string) => {
  await dashboardAcceptanceScenario.setPersonalLayout([widgetId(arg1)]);
  await page.reload();
});

When("I remove {string} in {string}", async ({ page, dashboardAcceptanceScenario }, arg1: string, arg2: string) => {
  await dashboardAcceptanceScenario.openWorkspace(page, arg2);
  await page.getByRole("button", { name: `Remove ${arg1}`, exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Dashboard updated.");
});

When("I open my dashboard in {string}", async ({ page, dashboardAcceptanceScenario }, arg1: string) => {
  await dashboardAcceptanceScenario.openWorkspace(page, arg1);
});

Then("I still see {string} in {string}", async ({ page, dashboardAcceptanceScenario }, arg1: string, arg2: string) => {
  await dashboardAcceptanceScenario.openWorkspace(page, arg2);
  await expect(page.getByRole("heading", { name: arg1, exact: true })).toBeVisible();
});

Then("it remains absent when I return to {string}", async ({ page, dashboardAcceptanceScenario }, arg1: string) => {
  await dashboardAcceptanceScenario.openWorkspace(page, arg1);
  await expect(page.getByRole("heading", { name: "My time off", exact: true })).toHaveCount(0);
});
