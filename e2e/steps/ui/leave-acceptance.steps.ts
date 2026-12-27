import { randomUUID } from "node:crypto";
import { expect, type Page } from "@playwright/test";
import type { ExecutionContext, Principal } from "@wyatt/kernel";
import { Given, Then, When } from "../../support/fixtures";
import type { DashboardAcceptanceScenario } from "../../support/dashboard-acceptance";

type RequestFixture = {
  names: readonly [string, string];
  requestIds: readonly [string, string];
  reviewerPrincipalId: Principal["id"];
};
const requestFixtures = new WeakMap<object, RequestFixture>();

Given("I am reviewing my assigned time-off requests as a line manager in {string}", async ({
  page, authScenario, dashboardAcceptanceScenario,
}, workspaceName: string) => {
  await dashboardAcceptanceScenario.signIn(page, authScenario, "line-manager");
  expect(workspaceName).toBe("Harbor Works");
});

Given("{string} and {string} both requested paid time off for April 12 and 13, 2027", async ({
  dashboardAcceptanceScenario,
}, firstName: string, secondName: string) => {
  const { actor, owner, wyatt } = dashboardAcceptanceScenario;
  if (!actor || !owner || !wyatt) throw new Error("Sign in as a line manager before seeding assigned requests");
  const requestIds: string[] = [];
  for (const displayName of [firstName, secondName]) {
    const personId = randomUUID();
    const profile = await wyatt.modules.workforce.createEmployeeProfile(owner, {
      displayName,
      personId,
      role: "Staff",
      managerId: "leave-acceptance-manager",
      engagementCategory: "employee",
      occupation: "Office administrator",
      jobTitle: "Office administrator",
    });
    if (!profile.ok) throw new Error(`Could not provision ${displayName}'s synthetic workforce profile (${profile.error.code})`);

    const requester: Principal = {
      id: `leave-requester-${randomUUID()}` as Principal["id"],
      kind: "user",
      verifiedContactEmail: `leave-requester-${randomUUID()}@wyatt.test`,
      permissions: ["timekeeping.time_away.submit.own"],
    };
    const linked = await wyatt.modules.workforce.linkEmployeeProfileAccount(owner, {
      employeeProfileId: profile.value.id,
      employeePrincipalId: requester.id,
    });
    if (!linked.ok) throw new Error(`Could not link ${displayName}'s synthetic workforce account (${linked.error.code})`);
    const submission = await wyatt.modules.timekeeping.submitTimeAwayRequest({ ...owner, principal: requester }, {
      requestReference: `leave-${randomUUID()}`,
      policyReference: "paid-time-off",
      startDate: "2027-04-12",
      endDate: "2027-04-13",
    });
    if (!submission.ok) throw new Error(`Could not create ${displayName}'s synthetic paid-time-off request (${submission.error.code})`);
    const assignment = await wyatt.modules.timekeeping.assignTimeAwayRequestDecision(owner, {
      requestId: submission.value,
      approverPrincipalId: actor.principal.id,
    });
    if (!assignment.ok) throw new Error(`Could not assign ${displayName}'s synthetic request (${assignment.error.code})`);
    requestIds.push(submission.value);
  }
  requestFixtures.set(dashboardAcceptanceScenario, {
    names: [firstName, secondName],
    requestIds: requestIds as unknown as readonly [string, string],
    reviewerPrincipalId: actor.principal.id,
  });
});

Given("both requests are assigned to me while a third is assigned to another manager", async ({ dashboardAcceptanceScenario }) => {
  const { actor, owner, wyatt } = dashboardAcceptanceScenario;
  const fixture = requestFixtures.get(dashboardAcceptanceScenario);
  if (!actor || !owner || !wyatt || !fixture) throw new Error("Seed the two assigned paid-time-off requests first");
  const requester: Principal = {
    id: `leave-out-of-scope-${randomUUID()}` as Principal["id"],
    kind: "user",
    verifiedContactEmail: `leave-out-of-scope-${randomUUID()}@wyatt.test`,
    permissions: ["timekeeping.time_away.submit.own"],
  };
  const submission = await wyatt.modules.timekeeping.submitTimeAwayRequest({ ...owner, principal: requester }, {
    requestReference: `leave-other-manager-${randomUUID()}`,
    policyReference: "paid-time-off",
    startDate: "2027-04-12",
    endDate: "2027-04-13",
  });
  if (!submission.ok) throw new Error(`Could not create the other manager's synthetic request (${submission.error.code})`);
  const assignment = await wyatt.modules.timekeeping.assignTimeAwayRequestDecision(owner, {
    requestId: submission.value,
    approverPrincipalId: "leave-another-manager" as Principal["id"],
  });
  if (!assignment.ok) throw new Error(`Could not assign the other manager's synthetic request (${assignment.error.code})`);
  requestFixtures.set(dashboardAcceptanceScenario, fixture);
});

When("I open the assigned time-off queue on my dashboard", async ({ page, dashboardAcceptanceScenario }) => {
  await page.goto(new URL("/dashboard", dashboardAcceptanceScenario.url).toString());
});

Then("I see separate pending requests labeled {string} and {string} for those dates", async ({ page }, firstName: string, secondName: string) => {
  const rows = page.locator("#dashboard-widget-team-time-off-review li");
  await expect(rows).toHaveCount(2);
  for (const displayName of [firstName, secondName]) {
    const matchingRow = rows.filter({ hasText: displayName });
    await expect(matchingRow).toHaveCount(1);
    await expect(matchingRow).toContainText("2027-04-12");
    await expect(matchingRow).toContainText("2027-04-13");
    await expect(matchingRow).toContainText("Pending");
  }
});

Then("I do not see requests assigned to a different manager", async ({ page }) => {
  await expect(page.locator("#dashboard-widget-team-time-off-review").getByRole("listitem")).toHaveCount(2);
});

When("I open the request for {string}", async ({ page }, displayName: string) => {
  const rows = page.locator("#dashboard-widget-team-time-off-review li");
  await rows.filter({ hasText: displayName }).getByRole("link").click();
});

Then("the pending request identifies {string}, paid time off and April 12 and 13, 2027", async ({ page }, displayName: string) => {
  const details = page.locator("#time-away-details");
  await expect(details).toContainText(displayName);
  await expect(details).toContainText("paid-time-off");
  await expect(details).toContainText("2027-04-12");
  await expect(details).toContainText("2027-04-13");
});

When("I approve Avery's request", async ({ page }) => {
  await page.getByRole("button", { name: "Approve request", exact: true }).click();
});

Then("I see confirmation that Avery's request was approved", async ({ page }) => {
  await expect(page.getByRole("status")).toHaveText("Time-off request approved.");
});

Then("only the request for {string} remains in my pending queue", async ({ page }, displayName: string) => {
  const rows = page.locator("#dashboard-widget-team-time-off-review li");
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText(displayName);
});
