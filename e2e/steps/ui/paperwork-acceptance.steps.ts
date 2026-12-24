import { randomUUID } from "node:crypto";
import { createDatabase, withOrganization } from "@wyatt/db";
import type { Page } from "@playwright/test";
import { expect } from "@playwright/test";
import type { ExecutionContext, Principal } from "@wyatt/kernel";
import { Given, When, Then } from "../../support/fixtures";

const casesByPage = new WeakMap<Page, Map<string, string>>();

async function createAssignedTrainingCase(
  dashboardAcceptanceScenario: import("../../support/dashboard-acceptance").DashboardAcceptanceScenario,
  reviewer: ExecutionContext,
  employeeName: string,
  caseReference: string,
): Promise<string> {
  const wyatt = dashboardAcceptanceScenario.wyatt;
  const owner = dashboardAcceptanceScenario.owner;
  if (!wyatt || !owner) throw new Error("Provision the synthetic HR reviewer workspace first");

  const employeePrincipalId = `paperwork-${randomUUID()}` as Principal["id"];
  const employeeProfileInput = {
    personId: randomUUID(),
    displayName: employeeName,
    role: "Employee",
    managerId: "paperwork-fixture-manager",
    engagementCategory: "employee",
    occupation: "Operations associate",
    jobTitle: "Operations associate",
  } as unknown as Parameters<typeof wyatt.modules.workforce.createEmployeeProfile>[1];
  const profile = await wyatt.modules.workforce.createEmployeeProfile(owner, employeeProfileInput);
  if (!profile.ok) throw new Error(`Could not create synthetic employee profile (${profile.error.code})`);
  const linked = await wyatt.modules.workforce.linkEmployeeProfileAccount(owner, {
    employeeProfileId: profile.value.id,
    employeePrincipalId,
  });
  if (!linked.ok) throw new Error(`Could not link synthetic employee account (${linked.error.code})`);

  const plan = await wyatt.modules.onboarding.prepareEmployeeOnboarding(owner, {
    employeePrincipalId,
    employmentApprovalReference: `paperwork-${caseReference}`,
    startsOn: "2027-04-01",
    requiredActions: [{ name: "Review training proof", instructions: "Provide the assigned training evidence." }],
  });
  if (!plan.ok) throw new Error(`Could not prepare the synthetic employee case (${plan.error.code})`);
  const evidence = await wyatt.modules.onboarding.requestEmployeeEvidence(reviewer, {
    employeePrincipalId,
    requirement: "Training proof",
    caseReference,
  });
  if (!evidence.ok) throw new Error(`Could not request synthetic training evidence (${evidence.error.code})`);
  const assigned = await wyatt.modules.onboarding.listAssignedEmployeeEvidence(reviewer, {});
  if (!assigned.ok || !assigned.value.some((item) => item.requestId === evidence.value && item.caseReference === caseReference)) {
    throw new Error(`The real onboarding service did not persist case reference ${caseReference}`);
  }
  return evidence.value;
}

Given("my assigned HR cases are {string} in {string} and {string} in {string}", async ({
  page, authScenario, dashboardAcceptanceScenario,
}, firstName: string, firstCase: string, secondName: string, secondCase: string) => {
  await dashboardAcceptanceScenario.signIn(page, authScenario, "hr-reviewer");
  const reviewer = dashboardAcceptanceScenario.actor;
  if (!reviewer) throw new Error("The synthetic HR reviewer was not provisioned");
  const ids = new Map<string, string>();
  ids.set(firstCase, await createAssignedTrainingCase(dashboardAcceptanceScenario, reviewer, firstName, firstCase));
  ids.set(secondCase, await createAssignedTrainingCase(dashboardAcceptanceScenario, reviewer, secondName, secondCase));
  casesByPage.set(page, ids);
});

Given("both cases require proof of training while {string} belongs to another reviewer", async ({
  page, dashboardAcceptanceScenario,
}, otherCase: string) => {
  const reviewer = dashboardAcceptanceScenario.actor;
  if (!reviewer || !casesByPage.has(page)) throw new Error("Create the assigned HR cases first");
  const anotherReviewer: ExecutionContext = {
    ...reviewer,
    principal: dashboardAcceptanceScenario.peer(),
  };
  await createAssignedTrainingCase(dashboardAcceptanceScenario, anotherReviewer, "Sam Rivera", otherCase);
});

When("I open my assigned paperwork queue", async ({ page, dashboardAcceptanceScenario }) => {
  await dashboardAcceptanceScenario.open(page);
  await expect(page.getByRole("heading", { name: "Assigned employee paperwork", exact: true })).toBeVisible();
});

Then("each in-scope item identifies its starter and case reference", async ({ page }) => {
  const queue = page.locator("#dashboard-widget-employee-evidence-review ul");
  for (const reference of ["Case 41", "Case 42"]) {
    const item = queue.locator("li").filter({ hasText: reference });
    await expect(item).toHaveCount(1);
    await expect(item).toContainText("Avery Chen");
  }
});

Then("I can open {string} directly from its queue entry", async ({ page }, caseReference: string) => {
  const queue = page.locator("#dashboard-widget-employee-evidence-review ul");
  await queue.locator("li").filter({ hasText: caseReference }).getByRole("link").click();
  await expect(page.locator("#hr-evidence-detail")).toBeVisible();
});

Then("cases outside my granted scope are absent", async ({ page }) => {
  await expect(page.locator("#dashboard-widget-employee-evidence-review > ul")).not.toContainText("Case 43");
});

type EvidenceCaseState = {
  readonly caseReference: string;
  readonly certificateReference: string;
  readonly certificateRequirement: string;
  readonly safetyRequirement: string;
  readonly otherRequirement: string;
};
const evidenceCaseByPage = new WeakMap<Page, EvidenceCaseState>();

async function createEvidenceCase(
  scenario: import("../../support/dashboard-acceptance").DashboardAcceptanceScenario,
  reviewer: ExecutionContext,
  caseReference: string,
  displayName: string,
  requirementNames: readonly string[],
): Promise<{ readonly requests: readonly string[]; readonly employeePrincipalId: string }> {
  const wyatt = scenario.wyatt;
  const owner = scenario.owner;
  if (!wyatt || !owner) throw new Error("Provision the synthetic HR reviewer workspace first");
  const employeePrincipalId = `paperwork-case-${randomUUID()}` as Principal["id"];
  const profile = await wyatt.modules.workforce.createEmployeeProfile(owner, {
    personId: randomUUID(), displayName,
    role: "Employee", managerId: "paperwork-case-manager", engagementCategory: "employee",
    occupation: "Operations associate", jobTitle: "Operations associate",
  } as unknown as Parameters<typeof wyatt.modules.workforce.createEmployeeProfile>[1]);
  if (!profile.ok) throw new Error(`Could not create synthetic evidence employee (${profile.error.code})`);
  const linked = await wyatt.modules.workforce.linkEmployeeProfileAccount(owner, {
    employeeProfileId: profile.value.id, employeePrincipalId,
  });
  if (!linked.ok) throw new Error(`Could not link synthetic evidence employee (${linked.error.code})`);
  const plan = await wyatt.modules.onboarding.prepareEmployeeOnboarding(owner, {
    employeePrincipalId, employmentApprovalReference: `paperwork-case-${caseReference}-${randomUUID()}`,
    startsOn: "2027-04-01", requiredActions: [{ name: "Submit starter evidence", instructions: "Submit the requested evidence." }],
  });
  if (!plan.ok) throw new Error(`Could not prepare synthetic evidence onboarding (${plan.error.code})`);
  const requests: string[] = [];
  for (const requirement of requirementNames) {
    const requested = await wyatt.modules.onboarding.requestEmployeeEvidence(reviewer, {
      employeePrincipalId, requirement, caseReference,
    });
    if (!requested.ok) throw new Error(`Could not request synthetic evidence (${requested.error.code})`);
    requests.push(requested.value);
  }
  return { requests, employeePrincipalId };
}

Given("I can review the submitted evidence for {string}", async ({
  page, authScenario, dashboardAcceptanceScenario,
}, caseReference: string) => {
  await dashboardAcceptanceScenario.signIn(page, authScenario, "hr-reviewer");
  const reviewer = dashboardAcceptanceScenario.actor;
  if (!reviewer) throw new Error("The synthetic HR reviewer was not provisioned");
  const state: EvidenceCaseState = {
    caseReference,
    certificateReference: randomUUID(),
    certificateRequirement: "Training certificate",
    safetyRequirement: "Safety checklist",
    otherRequirement: "Confidential equipment affidavit — Case 43",
  };
  const own = await createEvidenceCase(dashboardAcceptanceScenario, reviewer, caseReference, "Avery Chen", [
    state.certificateRequirement, state.safetyRequirement,
  ]);
  const certificateSubmission = await dashboardAcceptanceScenario.wyatt!.modules.onboarding.submitOwnEmployeeEvidence({
    ...reviewer, principal: { ...reviewer.principal, id: own.employeePrincipalId, permissions: [] },
  }, { requestId: own.requests[0], documentReference: state.certificateReference });
  if (!certificateSubmission.ok) throw new Error(`Could not submit synthetic certificate (${certificateSubmission.error.code})`);
  await createEvidenceCase(dashboardAcceptanceScenario, reviewer, "Case 43", "Sam Rivera", [state.otherRequirement]);
  const assigned = await dashboardAcceptanceScenario.wyatt!.modules.onboarding.listAssignedEmployeeEvidence(reviewer, {});
  if (!assigned.ok || !assigned.value.some((item) => item.requirement === state.certificateRequirement && item.caseReference === caseReference)
    || !assigned.value.some((item) => item.requirement === state.safetyRequirement && item.caseReference === caseReference)) {
    throw new Error("The real onboarding service did not persist the synthetic Case 42 evidence assignments and case reference");
  }
  evidenceCaseByPage.set(page, state);
});

Given("{string} has a submitted training certificate and an outstanding safety checklist", async ({ page }, caseReference: string) => {
  const state = evidenceCaseByPage.get(page);
  if (!state || state.caseReference !== caseReference) throw new Error("Provision the matching synthetic evidence case first");
});

When("I open {string} from my assigned paperwork queue", async ({ page }, caseReference: string) => {
  const state = evidenceCaseByPage.get(page);
  if (!state || state.caseReference !== caseReference) throw new Error("Provision the matching synthetic evidence case first");
  await page.reload();
  const queue = page.getByRole("region", { name: "Assigned employee paperwork" });
  await queue.getByRole("link").filter({ hasText: caseReference }).first().click();
});

Then("I see the submitted training certificate with its authorized evidence reference", async ({ page }) => {
  const state = evidenceCaseByPage.get(page);
  if (!state) throw new Error("Provision the synthetic evidence case first");
  const detail = page.getByRole("region", { name: "Paperwork details" });
  await expect(detail).toContainText(state.certificateRequirement);
  await expect(detail).toContainText("Submitted");
  await expect(detail).toContainText(state.certificateReference);
});

Then("I see the safety checklist listed as outstanding", async ({ page }) => {
  const state = evidenceCaseByPage.get(page);
  if (!state) throw new Error("Provision the synthetic evidence case first");
  await expect(page.getByRole("region", { name: "Paperwork details" })).toContainText(state.safetyRequirement);
  await expect(page.getByRole("region", { name: "Paperwork details" })).toContainText("Requested");
});

Then("I see no evidence from another starter's case", async ({ page }) => {
  const state = evidenceCaseByPage.get(page);
  if (!state) throw new Error("Provision the synthetic evidence case first");
  await expect(page.getByRole("region", { name: "Paperwork details" })).not.toContainText(state.otherRequirement);
});

const savedEvidenceLinkByPage = new WeakMap<Page, string>();
const reassignedEvidenceByPage = new WeakMap<Page, {
  readonly caseReference: string;
  readonly requirement: string;
  readonly documentReference: string;
  readonly employeeName: string;
}>();

Given("I saved a link to {string} while I was its assigned HR reviewer", async ({
  page, authScenario, dashboardAcceptanceScenario,
}, caseReference: string) => {
  await dashboardAcceptanceScenario.signIn(page, authScenario, "hr-reviewer");
  const reviewer = dashboardAcceptanceScenario.actor;
  const owner = dashboardAcceptanceScenario.owner;
  const ownerUrl = process.env.DATABASE_OWNER_URL;
  if (!reviewer || !owner || !ownerUrl) throw new Error("Provision the synthetic HR reviewer and owner database first");
  const employeeName = "Avery Chen";
  const requirement = `Training certificate — ${caseReference}`;
  const documentReference = randomUUID();
  const created = await createEvidenceCase(dashboardAcceptanceScenario, reviewer, caseReference, employeeName, [requirement]);
  const submitted = await dashboardAcceptanceScenario.wyatt!.modules.onboarding.submitOwnEmployeeEvidence({
    ...reviewer,
    principal: { ...reviewer.principal, id: created.employeePrincipalId, permissions: [] },
  }, { requestId: created.requests[0], documentReference });
  if (!submitted.ok) throw new Error(`Could not submit the synthetic evidence (${submitted.error.code})`);

  await dashboardAcceptanceScenario.open(page);
  const link = page.getByRole("region", { name: "Assigned employee paperwork" }).getByRole("link").filter({ hasText: requirement }).first();
  const href = await link.getAttribute("href");
  if (!href) throw new Error("The assigned paperwork queue did not provide a usable evidence link");
  savedEvidenceLinkByPage.set(page, new URL(href, page.url()).toString());
  const ownerDatabase = createDatabase(ownerUrl);
  try {
    await withOrganization(ownerDatabase, owner, async (_transaction, client) => {
      await client.query(
        `UPDATE onboarding.employee_evidence SET reviewer_principal_id = $1
         WHERE organization_id = $2::uuid AND id = $3::uuid`,
        [dashboardAcceptanceScenario.peer().id, owner.organizationId, created.requests[0]],
      );
    });
  } finally {
    await ownerDatabase.close();
  }
  reassignedEvidenceByPage.set(page, { caseReference, requirement, documentReference, employeeName });
});

Given("{string} has since been assigned to someone else", async ({ page }, caseReference: string) => {
  const state = reassignedEvidenceByPage.get(page);
  if (!state || state.caseReference !== caseReference) throw new Error("Prepare and reassign the matching synthetic case first");
});

When("I reopen the saved paperwork link", async ({ page }) => {
  const href = savedEvidenceLinkByPage.get(page);
  if (!href) throw new Error("Save a real assigned paperwork link first");
  await page.goto(href);
});

Then("I see a clear unavailable message without restricted paperwork details", async ({ page }) => {
  const state = reassignedEvidenceByPage.get(page);
  if (!state) throw new Error("Reassign a synthetic case first");
  const details = page.getByRole("region", { name: "Paperwork details" });
  await expect(details).toContainText("This paperwork is unavailable.");
  await expect(details).not.toContainText(state.caseReference);
  await expect(details).not.toContainText(state.employeeName);
  await expect(details).not.toContainText(state.requirement);
  await expect(details).not.toContainText(state.documentReference);
});

Then("I can return to my assigned paperwork queue", async ({ page }) => {
  await page.getByRole("link", { name: "Return to assigned paperwork", exact: true }).click();
  await expect(page.getByRole("region", { name: "Assigned employee paperwork" })).toBeVisible();
});

Then("{string} is absent from that queue", async ({ page }, caseReference: string) => {
  const queue = page.getByRole("region", { name: "Assigned employee paperwork" });
  await expect(queue).not.toContainText(caseReference);
});
