import { expect } from '@playwright/test';
import { Given, When, Then } from '../../support/fixtures';

import { widgetId, widgetPermission } from './dashboard-widget-step-helpers.ts';

Given("I use the shared layout containing only {string}", async ({ page, dashboardAcceptanceScenario }, arg1: string) => {
  await dashboardAcceptanceScenario.setWorkspaceDefault([widgetId(arg1)]);
  await page.reload();
});

When("an authorized editor adds {string} to the workspace default", async ({ page, dashboardAcceptanceScenario }, arg1: string) => {
  await dashboardAcceptanceScenario.setWorkspaceDefault([...dashboardAcceptanceScenario.workspaceDefault(), widgetId(arg1)]);
  await page.reload();
});

Then("on my next visit I see both {string} and {string}", async ({ page }, arg1: string, arg2: string) => {
  await expect(page.getByRole("heading", { name: arg1, exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: arg2, exact: true })).toBeVisible();
});

Given("I can also view {string}", async ({ dashboardAcceptanceScenario }, arg1: string) => {
  const permission = widgetPermission(arg1);
  if (permission && !dashboardAcceptanceScenario.actor?.principal.permissions.includes(permission)) {
    await dashboardAcceptanceScenario.grantRole("equipment-reviewer");
  }
});

When("an authorized editor replaces the default {string} with {string}", async ({ page, dashboardAcceptanceScenario }, _oldWidget: string, newWidget: string) => {
  await dashboardAcceptanceScenario.setWorkspaceDefault([widgetId(newWidget)]);
  await page.reload();
});

Then("on my next visit my only widget is still {string}", async ({ page }, arg1: string) => {
  await expect(page.getByRole("heading", { name: arg1, exact: true })).toBeVisible();
  await expect(page.getByRole("list", { name: "Widgets on your dashboard" }).getByRole("listitem")).toHaveCount(1);
});

Given("my only widget is {string}", async ({ page, dashboardAcceptanceScenario }, arg1: string) => {
  await dashboardAcceptanceScenario.setPersonalLayout([widgetId(arg1)]);
  await page.reload();
});

Given("I can view {string}", async ({ dashboardAcceptanceScenario }, arg1: string) => {
  const permission = widgetPermission(arg1);
  if (permission) expect(dashboardAcceptanceScenario.actor?.principal.permissions).toContain(permission);
});

When("an authorized editor adds {string} to the default", async ({ page, dashboardAcceptanceScenario }, arg1: string) => {
  await dashboardAcceptanceScenario.setWorkspaceDefault([widgetId(arg1)]);
  const actor = dashboardAcceptanceScenario.actor;
  const wyatt = dashboardAcceptanceScenario.wyatt;
  if (!actor || !wyatt) throw new Error("The dashboard account has not been provisioned");
  const inherited = await wyatt.modules.access.getMyDashboardLayout(actor, {});
  expect(inherited).toEqual({ ok: true, value: { widgetIds: [widgetId(arg1)], personalized: false, configured: true } });
  await page.reload();
});

Given("my personal layout is empty and the default contains only {string}", async ({ page, dashboardAcceptanceScenario }, arg1: string) => {
  await dashboardAcceptanceScenario.setWorkspaceDefault([widgetId(arg1)]);
  await dashboardAcceptanceScenario.setPersonalLayout([]);
  await page.reload();
});

When("an authorized editor saves the unchanged default", async ({ page, dashboardAcceptanceScenario }) => {
  await dashboardAcceptanceScenario.setWorkspaceDefault(dashboardAcceptanceScenario.workspaceDefault());
  await page.reload();
});

Then("my dashboard remains empty", async ({ page, dashboardAcceptanceScenario }) => {
  await expect(page.getByText("Your dashboard has no widgets.", { exact: true })).toBeVisible();
  const actor = dashboardAcceptanceScenario.actor;
  const wyatt = dashboardAcceptanceScenario.wyatt;
  if (!actor || !wyatt) throw new Error("The dashboard account has not been provisioned");
  const current = await wyatt.modules.access.getMyDashboardLayout(actor, {});
  expect(current).toEqual({ ok: true, value: { widgetIds: [], personalized: true, configured: true } });
});

Then("my dashboard has no widgets", async ({}) => {
  // Step: Then my dashboard has no widgets
  // From: e2e/features/pages/customizable-dashboard.feature:119:7
  throw new Error("Needs implementation");
});

Then("I can choose {string} from the available-widget list", async ({}, arg1: string) => {
  // Step: And I can choose "My work profile" from the available-widget list
  // From: e2e/features/pages/customizable-dashboard.feature:120:7
  throw new Error("Needs implementation");
});

Given("my personal layout is empty and I can view my own time-off requests", async ({ page, dashboardAcceptanceScenario }) => {
  await dashboardAcceptanceScenario.setPersonalLayout([]);
  expect(dashboardAcceptanceScenario.actor?.principal.permissions).toContain("timekeeping.time_away.read.own");
  await page.reload();
});

When("I open the available-widget list from the empty dashboard using the keyboard", async ({ page }) => {
  await expect(page.getByRole("heading", { name: "Available widgets", exact: true })).toBeVisible();
  const button = page.getByRole("button", { name: "Add My time off", exact: true });
  for (let i = 0; i < 12 && !(await button.evaluate((element) => document.activeElement === element)); i += 1) {
    await page.keyboard.press("Tab");
  }
  await expect(button).toBeFocused();
});

When("I choose {string} using the keyboard", async ({ page }, arg1: string) => {
  const button = page.getByRole("button", { name: `Add ${arg1}`, exact: true });
  await expect(button).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status")).toHaveText("Dashboard updated.");
});

Then("I can reach {string} on my dashboard without a pointer", async ({ page }, arg1: string) => {
  await expect(page.getByRole("heading", { name: arg1, exact: true })).toBeVisible();
});

Then("I can tell that the widget was added", async ({ page }) => {
  await expect(page.getByRole("status")).toHaveText("Dashboard updated.");
});

Given("I removed {string} from my personal layout before losing review access", async ({ page, dashboardAcceptanceScenario }, arg1: string) => {
  if (arg1 !== "Equipment approval queue") throw new Error(`Unsupported stale widget scenario: ${arg1}`);
  await dashboardAcceptanceScenario.grantRole("equipment-reviewer");
  await dashboardAcceptanceScenario.setPersonalLayout([widgetId("My work profile")]);
  await dashboardAcceptanceScenario.revokeRole("equipment-reviewer");
  await page.reload();
});

Given("no equipment widget or request count is visible to me", async ({ page }) => {
  await expect(page.getByRole("heading", { name: "Equipment approval queue", exact: true })).toHaveCount(0);
  await expect(page.getByText("Awaiting approval", { exact: true })).toHaveCount(0);
});

When("my equipment review permission is restored", async ({ dashboardAcceptanceScenario }) => {
  await dashboardAcceptanceScenario.grantRole("equipment-reviewer");
});

When("I return to the dashboard with one newly assigned laptop request", async ({ page, dashboardAcceptanceScenario }) => {
  const actor = dashboardAcceptanceScenario.actor;
  if (!actor) throw new Error("The dashboard account has not been provisioned");
  await dashboardAcceptanceScenario.seedAssignedEquipmentRequest("Harbor Works", "laptop", actor.principal.id);
  await page.reload();
});

Then("the queue remains absent from my personal layout", async ({ page, dashboardAcceptanceScenario }) => {
  const actor = dashboardAcceptanceScenario.actor;
  const wyatt = dashboardAcceptanceScenario.wyatt;
  if (!actor || !wyatt) throw new Error("The dashboard account has not been provisioned");
  const layout = await wyatt.modules.access.getMyDashboardLayout(actor, {});
  expect(layout).toEqual({ ok: true, value: { widgetIds: [widgetId("My work profile")], personalized: true, configured: true } });
  await expect(page.getByRole("heading", { name: "Equipment approval queue", exact: true })).toHaveCount(0);
});

Then("I see only the newly assigned laptop request", async ({ page }) => {
  await expect(page.getByText("1 × laptop", { exact: true })).toBeVisible();
  await expect(page.getByText("Awaiting approval", { exact: true })).toHaveCount(1);
});

Given("my saved {string} was hidden when I lost permission", async ({ page, dashboardAcceptanceScenario }, arg1: string) => {
  if (arg1 !== "Equipment approval queue") throw new Error(`Unsupported stale widget scenario: ${arg1}`);
  await dashboardAcceptanceScenario.grantRole("equipment-reviewer");
  await dashboardAcceptanceScenario.setPersonalLayout([widgetId(arg1), widgetId("My work profile")]);
  const actor = dashboardAcceptanceScenario.actor;
  if (!actor) throw new Error("The dashboard account has not been provisioned");
  await dashboardAcceptanceScenario.seedAssignedEquipmentRequest("Harbor Works", "laptop", actor.principal.id);
  await dashboardAcceptanceScenario.revokeRole("equipment-reviewer");
  await page.reload();
});

Given("a previously assigned request has since moved to another reviewer", async ({ dashboardAcceptanceScenario }) => {
  await dashboardAcceptanceScenario.reassignSeededEquipmentRequest("Harbor Works", "laptop", dashboardAcceptanceScenario.peer().id);
});

Then("I can tell whether {string} is already on my dashboard", async ({ page }, arg1: string) => {
  await expect(page.getByRole("list", { name: "Widgets on your dashboard" }).getByText(arg1, { exact: true })).toBeVisible();
  const list = page.getByRole("list", { name: "Available widgets" });
  const choice = list.getByRole("listitem").filter({ hasText: arg1 });
  await expect(choice).toContainText("On your dashboard");
  await expect(choice.getByRole("link", { name: `Open ${arg1}`, exact: true })).toBeVisible();
});

Then("I can reach the queue from the list without creating a duplicate widget", async ({ page }) => {
  const list = page.getByRole("list", { name: "Available widgets" });
  await list.getByRole("link", { name: "Open Equipment approval queue", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Equipment approval queue", exact: true })).toBeVisible();
  await expect(page.getByRole("list", { name: "Widgets on your dashboard" }).getByText("Equipment approval queue", { exact: true })).toHaveCount(1);
});

Then("the reassigned request is absent from the queue and its count", async ({ page }) => {
  await expect(page.getByText("1 × laptop", { exact: true })).toHaveCount(0);
  await expect(page.getByText("Awaiting approval", { exact: true })).toHaveCount(0);
});
