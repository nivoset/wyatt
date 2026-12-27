import { expect } from '@playwright/test';
import { Given, When, Then } from '../../support/fixtures';

import { widgetId, widgetPermission } from './dashboard-widget-step-helpers.ts';

Given("I am signed in to {string} with dashboard access", async ({ page, authScenario, dashboardAcceptanceScenario }, arg1: string) => {
  expect(arg1).toBe("Harbor Works");
  await dashboardAcceptanceScenario.signIn(page, authScenario, "employee");
  // Step: Given I am signed in to "Harbor Works" with dashboard access
  // From: e2e/features/pages/customizable-dashboard.feature:6:5
});

Given("I have no personal layout in {string}", async ({ dashboardAcceptanceScenario }, arg1: string) => {
  expect(arg1).toBe("Harbor Works");
  const actor = dashboardAcceptanceScenario.actor;
  if (!actor || !dashboardAcceptanceScenario.wyatt) throw new Error("The dashboard account has not been provisioned");
  const result = await dashboardAcceptanceScenario.wyatt.modules.access.getMyDashboardLayout(actor, {});
  expect(result).toEqual({ ok: true, value: { widgetIds: [], personalized: false, configured: false } });
  // Step: Given I have no personal layout in "Harbor Works"
  // From: e2e/features/pages/customizable-dashboard.feature:12:7
});

Given("the default contains {string} and {string}", async ({ dashboardAcceptanceScenario }, arg1: string, arg2: string) => {
  const widgets = new Map([["My work profile", "my-work-profile"], ["My time off", "my-time-off"], ["Equipment approval queue", "equipment-review-queue"]]);
  const widgetIds = [widgets.get(arg1), widgets.get(arg2)];
  if (widgetIds.some((id) => id === undefined)) throw new Error(`Unsupported dashboard widget pair: ${arg1}, ${arg2}`);
  await dashboardAcceptanceScenario.setWorkspaceDefault(widgetIds as string[]);
  // Step: And the default contains "My time off" and "Equipment approval queue"
  // From: e2e/features/pages/customizable-dashboard.feature:13:7
});

Given("I can view my own time-off requests but cannot view equipment approvals", async ({ dashboardAcceptanceScenario }) => {
  expect(dashboardAcceptanceScenario.actor?.principal.permissions).toContain("timekeeping.time_away.read.own");
  expect(dashboardAcceptanceScenario.actor?.principal.permissions).not.toContain("procurement.request.read_assigned");
  // Step: And I can view my own time-off requests but cannot view equipment approvals
  // From: e2e/features/pages/customizable-dashboard.feature:14:7
});

When("I open my dashboard", async ({ page, dashboardAcceptanceScenario }) => {
  await dashboardAcceptanceScenario.open(page);
  // Step: When I open my dashboard
  // From: e2e/features/pages/customizable-dashboard.feature:15:7
});

Then("I see neither {string} nor its pending count", async ({ page }, arg1: string) => {
  await expect(page.getByRole("heading", { name: arg1, exact: true })).toHaveCount(0);
  await expect(page.getByText(/pending(?: requests)?\s*[:(]?\s*\d+/i)).toHaveCount(0);
  // Step: And I see neither "Equipment approval queue" nor its pending count
  // From: e2e/features/pages/customizable-dashboard.feature:17:7
});

Then("{string} remains available to add", async ({ page }, arg1: string) => {
  await expect(page.getByRole("button", { name: `Add ${arg1}`, exact: true })).toBeVisible();
});

Given("I can view my own time-off requests", async ({ dashboardAcceptanceScenario }) => {
  expect(dashboardAcceptanceScenario.actor?.principal.permissions).toContain("timekeeping.time_away.read.own");
  // Step: Given I can view my own time-off requests
  // From: e2e/features/pages/customizable-dashboard.feature:21:7
});

Given("I have no permission to view equipment approvals", async ({ dashboardAcceptanceScenario }) => {
  expect(dashboardAcceptanceScenario.actor?.principal.permissions).not.toContain("procurement.request.read_assigned");
  // Step: And I have no permission to view equipment approvals
  // From: e2e/features/pages/customizable-dashboard.feature:22:7
});

Given("my dashboard shows only {string} as a widget", async ({ dashboardAcceptanceScenario }, arg1: string) => {
  await dashboardAcceptanceScenario.setPersonalLayout([widgetId(arg1)]);
  // Step: And my dashboard shows only "My work profile" as a widget
  // From: e2e/features/pages/customizable-dashboard.feature:23:7
});

When("I open the available-widget list", async ({ page }) => {
  await page.reload();
  await expect(page.getByRole("heading", { name: "Available widgets", exact: true })).toBeVisible();
  // Step: When I open the available-widget list
  // From: e2e/features/pages/customizable-dashboard.feature:24:7
});

Then("I can find {string}", async ({ page }, arg1: string) => {
  await expect(page.getByRole("button", { name: `Add ${arg1}`, exact: true })).toBeVisible();
  // Step: Then I can find "My time off"
  // From: e2e/features/pages/customizable-dashboard.feature:25:7
});

Then("{string} is unavailable to add", async ({ page }, arg1: string) => {
  await expect(page.getByRole("button", { name: `Add ${arg1}`, exact: true })).toHaveCount(0);
  // Step: And "Equipment approval queue" is unavailable to add
  // From: e2e/features/pages/customizable-dashboard.feature:26:7
});

When("I add {string}", async ({ page }, arg1: string) => {
  await page.getByRole("button", { name: `Add ${arg1}`, exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Dashboard updated.");
  // Step: When I add "My time off"
  // From: e2e/features/pages/customizable-dashboard.feature:27:7
});

Then("my dashboard shows both {string} and {string}", async ({ page }, arg1: string, arg2: string) => {
  const widgets = page.getByRole("list", { name: "Widgets on your dashboard" });
  await expect(widgets.getByText(arg1, { exact: true })).toBeVisible();
  await expect(widgets.getByText(arg2, { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: arg1, exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: arg2, exact: true })).toBeVisible();
  // Step: Then my dashboard shows both "My time off" and "My work profile"
  // From: e2e/features/pages/customizable-dashboard.feature:28:7
});

Given("{string} is available in my open widget list", async ({ page, dashboardAcceptanceScenario }, arg1: string) => {
  if (arg1 !== "Equipment approval queue") throw new Error(`Unsupported stale-widget scenario: ${arg1}`);
  await dashboardAcceptanceScenario.setPersonalLayout([widgetId("My work profile")]);
  await dashboardAcceptanceScenario.grantRole("equipment-reviewer");
  await page.reload();
  await expect(page.getByRole("button", { name: `Add ${arg1}`, exact: true })).toBeVisible();
  // Step: Given "Equipment approval queue" is available in my open widget list
  // From: e2e/features/pages/customizable-dashboard.feature:32:7
});

Given("my equipment review access is revoked while the list is open", async ({ dashboardAcceptanceScenario }) => {
  await dashboardAcceptanceScenario.revokeRole("equipment-reviewer");
  // Step: And my equipment review access is revoked while the list is open
  // From: e2e/features/pages/customizable-dashboard.feature:33:7
});

When("I try to add {string}", async ({ page }, arg1: string) => {
  await page.getByRole("button", { name: `Add ${arg1}`, exact: true }).click();
  // Step: When I try to add "Equipment approval queue"
  // From: e2e/features/pages/customizable-dashboard.feature:34:7
});

Then("I learn that the widget is no longer available", async ({ page }) => {
  await expect(page.getByRole("status")).toHaveText("This widget is no longer available. Your dashboard was not changed.");
  // Step: Then I learn that the widget is no longer available
  // From: e2e/features/pages/customizable-dashboard.feature:35:7
});

Then("my layout remains unchanged", async ({ dashboardAcceptanceScenario }) => {
  const actor = dashboardAcceptanceScenario.actor;
  if (!actor || !dashboardAcceptanceScenario.wyatt) throw new Error("The dashboard account has not been provisioned");
  const layout = await dashboardAcceptanceScenario.wyatt.modules.access.getMyDashboardLayout(actor, {});
  expect(layout).toEqual({ ok: true, value: { widgetIds: ["my-work-profile"], personalized: true, configured: true } });
  // Step: And my layout remains unchanged
  // From: e2e/features/pages/customizable-dashboard.feature:36:7
});

Then("I see no equipment requests or approval counts", async ({ page }) => {
  await expect(page.getByRole("heading", { name: "Equipment approval queue", exact: true })).toHaveCount(0);
  await expect(page.getByText(/pending(?: requests)?\s*[:(]?\s*\d+/i)).toHaveCount(0);
  // Step: And I see no equipment requests or approval counts
  // From: e2e/features/pages/customizable-dashboard.feature:37:7
});
