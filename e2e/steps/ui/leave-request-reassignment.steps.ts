import { randomUUID } from "node:crypto";
import { expect, type Page } from "@playwright/test";
import type { ExecutionContext, Principal } from "@wyatt/kernel";
import { Given, Then, When } from "../../support/fixtures";
import { createManagerContext } from './leave-request-step-helpers.ts';

type ReassignmentFixture = {
  requestId: string;
  newApprover: ExecutionContext;
};
const reassignmentFixtures = new WeakMap<object, ReassignmentFixture>();


Given("I am the assigned approver for a pending paid time-off request", async ({ dashboardAcceptanceScenario, page }) => {
  const { actor, owner, wyatt } = dashboardAcceptanceScenario;
  if (!actor || !owner || !wyatt) throw new Error("Sign in as a line manager before seeding an assigned request");
  const requester: Principal = { ...dashboardAcceptanceScenario.peer(), permissions: ["timekeeping.time_away.submit.own"] };
  const submitted = await wyatt.modules.timekeeping.submitTimeAwayRequest({ ...owner, principal: requester }, {
    requestReference: `leave-reassigned-${randomUUID()}`,
    policyReference: "paid-time-off",
    startDate: "2027-04-12",
    endDate: "2027-04-13",
  });
  if (!submitted.ok) throw new Error(`Could not create a pending synthetic request (${submitted.error.code})`);
  const assigned = await wyatt.modules.timekeeping.assignTimeAwayRequestDecision(owner, {
    requestId: submitted.value,
    approverPrincipalId: actor.principal.id,
  });
  if (!assigned.ok) throw new Error(`Could not assign the synthetic request (${assigned.error.code})`);
  const visible = await wyatt.modules.timekeeping.listAssignedPendingTimeAwayRequests({ ...actor, now: new Date() }, {});
  if (!visible.ok || !visible.value.some(({ id }) => id === submitted.value)) {
    throw new Error("The synthetic request did not appear in the assigned-review service queue");
  }
  await page.reload();
  reassignmentFixtures.set(dashboardAcceptanceScenario, {
    requestId: submitted.value,
    newApprover: await createManagerContext(dashboardAcceptanceScenario),
  });
});

When("I open that request from my dashboard", async ({ page }) => {
  await page.getByRole("link", { name: "Time off: 2027-04-12 to 2027-04-13", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Time-off request details", exact: true })).toBeVisible();
});

When("the request is reassigned before I approve it", async ({ dashboardAcceptanceScenario }) => {
  const { actor, owner, wyatt } = dashboardAcceptanceScenario;
  const fixture = reassignmentFixtures.get(dashboardAcceptanceScenario);
  if (!actor || !owner || !wyatt || !fixture) throw new Error("Seed the assigned request before reassigning it");
  const reassigned = await wyatt.modules.timekeeping.reassignTimeAwayRequestDecision(owner, {
    requestId: fixture.requestId,
    currentApproverPrincipalId: actor.principal.id,
    newApproverPrincipalId: fixture.newApprover.principal.id,
  });
  if (!reassigned.ok) throw new Error(`Could not reassign the synthetic request (${reassigned.error.code})`);
});

When("I try to approve the request", async ({ page }) => {
  await page.getByRole("button", { name: "Approve request", exact: true }).click();
});

Then("I see that Wyatt could not approve the request because it is no longer assigned to me", async ({ page }) => {
  await expect(page.locator("#time-away-details").getByRole("alert")).toHaveText("Wyatt could not approve this request. It may no longer be assigned to you.");
});

Then("I do not see confirmation that the request was approved", async ({ page }) => {
  await expect(page.getByRole("status")).toHaveCount(0);
});

Then("the request no longer appears in my assigned pending queue", async ({ page }) => {
  await expect(page.locator("#dashboard-widget-team-time-off-review").getByRole("link", {
    name: "Time off: 2027-04-12 to 2027-04-13", exact: true,
  })).toHaveCount(0);
});

Then("the new approver still sees the request awaiting a decision", async ({ dashboardAcceptanceScenario }) => {
  const { wyatt } = dashboardAcceptanceScenario;
  const fixture = reassignmentFixtures.get(dashboardAcceptanceScenario);
  if (!wyatt || !fixture) throw new Error("The request has not been reassigned");
  const assigned = await wyatt.modules.timekeeping.listAssignedPendingTimeAwayRequests(fixture.newApprover, {});
  if (!assigned.ok) throw new Error(`Could not list requests for the new approver (${assigned.error.code})`);
  expect(assigned.value.some(({ id }) => id === fixture.requestId)).toBe(true);
});
