import { randomUUID } from "node:crypto";
import { expect, type Page } from "@playwright/test";
import type { ExecutionContext, Principal } from "@wyatt/kernel";
import { Given, Then, When } from "../../support/fixtures";
import { createManagerContext } from './leave-request-step-helpers.ts';

type EmployeeApprovalFixture = {
  manager: ExecutionContext;
  requestId?: string;
};
const employeeApprovalFixtures = new WeakMap<object, EmployeeApprovalFixture>();

Given("I am signed in as an employee with paid time-off access", async ({ page, authScenario, dashboardAcceptanceScenario }) => {
  await dashboardAcceptanceScenario.signIn(page, authScenario, "employee");
});

Given("another employee has a pending request for April 12 and 13, 2027", async ({ dashboardAcceptanceScenario }) => {
  const { actor, owner, wyatt } = dashboardAcceptanceScenario;
  if (!actor || !owner || !wyatt) throw new Error("Sign in as an employee before seeding another employee's request");
  const requester: Principal = { ...dashboardAcceptanceScenario.peer(), permissions: ["timekeeping.time_away.submit.own"] };
  const submitted = await wyatt.modules.timekeeping.submitTimeAwayRequest({ ...owner, principal: requester }, {
    requestReference: `leave-other-${randomUUID()}`,
    policyReference: "paid-time-off",
    startDate: "2027-04-12",
    endDate: "2027-04-13",
  });
  if (!submitted.ok) throw new Error(`Could not create another employee's synthetic request (${submitted.error.code})`);
  const assigned = await wyatt.modules.timekeeping.assignTimeAwayRequestDecision(owner, {
    requestId: submitted.value,
    approverPrincipalId: `leave-other-manager-${randomUUID()}` as Principal["id"],
  });
  if (!assigned.ok) throw new Error(`Could not assign the other employee's synthetic request (${assigned.error.code})`);
});

Given("my manager reviews my paid time-off requests", async ({ dashboardAcceptanceScenario }) => {
  const manager = await createManagerContext(dashboardAcceptanceScenario);
  employeeApprovalFixtures.set(dashboardAcceptanceScenario, { manager });
});

When("I submit a request under {string} for April 12 and 13, 2027", async ({ page }, policyReference: string) => {
  const timeOff = page.getByRole("region", { name: "My time off" });
  await timeOff.getByRole("combobox", { name: "Time-off policy" }).selectOption(policyReference);
  await timeOff.getByLabel("Start date").fill("2027-04-12");
  await timeOff.getByLabel("End date").fill("2027-04-13");
  await timeOff.getByRole("button", { name: "Submit request", exact: true }).click();
});

Then("I see my request for those dates awaiting review", async ({ page }) => {
  const request = page.getByRole("list", { name: "My time-off requests" }).getByRole("listitem");
  await expect(request).toHaveCount(1);
  await expect(request).toContainText("2027-04-12");
  await expect(request).toContainText("2027-04-13");
  await expect(request).toContainText("Pending review");
});

When("my manager approves my request", async ({ dashboardAcceptanceScenario }) => {
  const { actor, owner, wyatt } = dashboardAcceptanceScenario;
  const fixture = employeeApprovalFixtures.get(dashboardAcceptanceScenario);
  if (!actor || !owner || !wyatt || !fixture) throw new Error("Prepare the employee and manager before approval");
  const requests = await wyatt.modules.timekeeping.listOwnTimeAwayRequests(actor, {});
  if (!requests.ok) throw new Error(`Could not list the employee's synthetic requests (${requests.error.code})`);
  const request = requests.value.find(({ startDate, endDate, status }) => startDate === "2027-04-12" && endDate === "2027-04-13" && status === "pending");
  if (!request) throw new Error("The employee's pending synthetic request was not persisted");
  const assigned = await wyatt.modules.timekeeping.assignTimeAwayRequestDecision(owner, {
    requestId: request.id,
    approverPrincipalId: fixture.manager.principal.id,
  });
  if (!assigned.ok) throw new Error(`Could not assign the employee's request to their manager (${assigned.error.code})`);
  const approved = await wyatt.modules.timekeeping.decideAssignedTimeAwayRequest({ ...fixture.manager, now: new Date() }, {
    requestId: request.id,
    decision: "approved",
    // The request is persisted by the real UI action using wall-clock time.
    // Give the synthetic reviewer a current clock for its subsequent service decision.
  });
  if (!approved.ok) throw new Error(`Could not approve the employee's request (${approved.error.code})`);
  fixture.requestId = request.id;
});

When("I return to my employee dashboard", async ({ page, dashboardAcceptanceScenario }) => {
  await page.goto(dashboardAcceptanceScenario.url);
});

Then("I see my April 12 and 13, 2027 request marked approved", async ({ page }) => {
  const requests = page.getByRole("list", { name: "My time-off requests" });
  const request = requests.getByRole("listitem");
  await expect(request).toHaveCount(1);
  await expect(request).toContainText("2027-04-12");
  await expect(request).toContainText("2027-04-13");
  await expect(request).toContainText("Approved");
});

Then("the approved request still shows the {string} policy", async ({ page }, policyReference: string) => {
  const requests = page.getByRole("list", { name: "My time-off requests" });
  await expect(requests.getByRole("listitem")).toContainText(policyReference);
});

Then("I do not see another employee's request", async ({ page }) => {
  const requests = page.getByRole("list", { name: "My time-off requests" });
  await expect(requests.getByRole("listitem")).toHaveCount(1);
  await expect(requests).not.toContainText("2027-04-19");
});
