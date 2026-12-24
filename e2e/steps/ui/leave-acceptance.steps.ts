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

type EmployeeApprovalFixture = {
  manager: ExecutionContext;
  requestId?: string;
};

type ReassignmentFixture = {
  requestId: string;
  newApprover: ExecutionContext;
};

const requestFixtures = new WeakMap<object, RequestFixture>();
const employeeApprovalFixtures = new WeakMap<object, EmployeeApprovalFixture>();
const reassignmentFixtures = new WeakMap<object, ReassignmentFixture>();

async function createManagerContext(
  dashboardAcceptanceScenario: DashboardAcceptanceScenario,
): Promise<ExecutionContext> {
  const owner = dashboardAcceptanceScenario.owner;
  const wyatt = dashboardAcceptanceScenario.wyatt;
  if (!owner || !wyatt) throw new Error("Provision a workspace before creating a synthetic manager");
  const email = `leave-manager-${randomUUID()}@wyatt.test`;
  await dashboardAcceptanceScenario.seedLinkedRoleMember(email);
  const granted = await wyatt.modules.access.grantWorkspaceRole(owner, {
    targetPrincipalId: dashboardAcceptanceScenario.roleMemberPrincipalId(email)!,
    roleId: "line-manager",
  });
  if (!granted.ok) throw new Error(`Could not grant the synthetic manager role (${granted.error.code})`);
  const context = dashboardAcceptanceScenario.roleMemberContext(email);
  const permissions = await wyatt.modules.access.getOwnWorkspacePermissions(context, {});
  if (!permissions.ok) throw new Error(`Could not resolve synthetic manager permissions (${permissions.error.code})`);
  return { ...context, principal: { ...context.principal, permissions: permissions.value } };
}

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
