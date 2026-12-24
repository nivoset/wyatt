import { expect } from "@playwright/test";
import { Given, When, Then } from "../../support/fixtures";

const selectedContractorTaskByPage = new WeakMap<import("@playwright/test").Page, string>();

Given("my outstanding contractor tasks cover {string} and {string}", async ({
  page, authScenario, contractorDashboardAcceptanceScenario,
}, firstTask: string, secondTask: string) => {
  await authScenario.useMatchingVerifiedEmail();
  await authScenario.signUpWithProvider("development-github");
  const response = await page.request.get(new URL("/api/auth/get-session", page.url()).toString());
  if (!response.ok()) throw new Error(`Could not read the contractor account session (${response.status()})`);
  const session = await response.json() as { user?: { id?: string; email?: string; emailVerified?: boolean } };
  const user = session.user;
  if (!user?.id || !user.email || user.emailVerified !== true) throw new Error("The test provider did not create a verified contractor account");
  const task = (name: string) => ({
    name,
    documentLabel: name === "Site safety" ? "Site safety handbook" : `${name} guide`,
    instructions: "Use this assigned reference while completing the outstanding task.",
  });
  await contractorDashboardAcceptanceScenario.provisionLinkedContractor(
    { id: user.id, email: user.email },
    [task(firstTask), task(secondTask)],
    "Other contractor private task",
  );
});

Given("another contractor has a similar task outside my access", async ({ contractorDashboardAcceptanceScenario }) => {
  expect(contractorDashboardAcceptanceScenario.otherContractorDocumentReference).toBeTruthy();
});

When("I view my contractor checklist", async ({ page, contractorDashboardAcceptanceScenario }) => {
  await page.goto(contractorDashboardAcceptanceScenario.url);
});

Then("I can distinguish {string} from {string} before opening either task", async ({
  page, contractorDashboardAcceptanceScenario,
}, firstTask: string, secondTask: string) => {
  const checklist = page.getByRole("region", { name: "My onboarding checklist" });
  await expect(checklist.getByRole("listitem")).toHaveCount(2);
  await expect(checklist.getByRole("link", { name: "Other contractor private task", exact: true })).toHaveCount(0);
  for (const name of [firstTask, secondTask]) {
    await expect(checklist.getByRole("link", { name, exact: true })).toHaveCount(1);
  }
  await expect(checklist).not.toContainText("Other contractor private task");
  await expect(checklist).not.toContainText(contractorDashboardAcceptanceScenario.otherContractorDocumentReference);
});

When("I open the {string} task", async ({ page }, name: string) => {
  selectedContractorTaskByPage.set(page, name);
  await page.getByRole("region", { name: "My onboarding checklist" }).getByRole("link", { name, exact: true }).click();
  await expect(page.getByRole("heading", { name: "Engagement document review", exact: true })).toBeVisible();
});

Then("I can identify its engagement and assigned document references", async ({ page, contractorDashboardAcceptanceScenario }) => {
  const taskName = selectedContractorTaskByPage.get(page);
  const task = contractorDashboardAcceptanceScenario.taskAssignments.find((item) => item.name === taskName);
  if (!task) throw new Error("The selected synthetic contractor task was not provisioned");
  const details = page.locator("#document-review-details");
  await expect(details).toContainText(task.engagementId);
  for (const reference of task.documentReferences) await expect(details).toContainText(reference);
});

Then("the instructions identify where to find {string} using its document reference", async ({
  page, contractorDashboardAcceptanceScenario,
}, documentLabel: string) => {
  const taskName = selectedContractorTaskByPage.get(page);
  const task = contractorDashboardAcceptanceScenario.taskAssignments.find((item) => item.name === taskName);
  if (!task || task.documentLabel !== documentLabel) throw new Error(`The selected task does not assign ${documentLabel}`);
  const details = page.locator("#document-review-details");
  await expect(details).toContainText(documentLabel);
  for (const reference of task.documentReferences) await expect(details).toContainText(reference);
});

Then("the task remains outstanding when opened", async ({ page }) => {
  await expect(page.locator("#document-review-details")).toContainText("Status: Outstanding");
});

Then("the other contractor's task is absent", async ({ page, contractorDashboardAcceptanceScenario }) => {
  const details = page.locator("#document-review-details");
  await expect(details).not.toContainText(contractorDashboardAcceptanceScenario.otherContractorTaskName);
  await expect(details).not.toContainText(contractorDashboardAcceptanceScenario.otherContractorTaskInstructions);
  await expect(details).not.toContainText(contractorDashboardAcceptanceScenario.otherContractorDocumentReference);
});
