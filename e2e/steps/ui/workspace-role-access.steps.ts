import { expect } from '@playwright/test';
import { Given, When, Then } from '../../support/fixtures';

const samRiveraEmail = 'sam-rivera@example.test';

function requireSamRiveraPrincipalId(dashboardAcceptanceScenario: { roleMemberPrincipalId(email: string): string | undefined }): string {
  const principalId = dashboardAcceptanceScenario.roleMemberPrincipalId(samRiveraEmail);
  if (!principalId) throw new Error('Sam Rivera must be provisioned as a linked role fixture before checking his assignment');
  return principalId;
}

Given("I am signed in as an employee with dashboard access but no role management permission in {string}", async ({ page, authScenario, dashboardAcceptanceScenario }, arg1: string) => {
  if (arg1 !== "Harbor Works") throw new Error(`Unsupported roles workspace: ${arg1}`);
  await dashboardAcceptanceScenario.signIn(page, authScenario, "employee");
  expect(dashboardAcceptanceScenario.actor?.principal.permissions).not.toContain("access.workspace_role.manage");
});

Given("{string} has active role assignments", async ({ dashboardAcceptanceScenario }, arg1: string) => {
  expect(await dashboardAcceptanceScenario.hasActiveRoleAssignments(arg1)).toBe(true);
});

When("I open {string} directly in {string}", async ({ page, dashboardAcceptanceScenario }, arg1: string, arg2: string) => {
  if (arg2 !== "Harbor Works" && arg2 !== "Pine Studio") throw new Error(`Unsupported roles workspace: ${arg2}`);
  await dashboardAcceptanceScenario.openWorkspace(page, arg2);
  await page.goto(new URL(arg1, page.url()).toString());
});

Then("I see that workspace roles are unavailable to me", async ({ page }) => {
  await expect(page.getByRole("heading", { name: "Workspace roles unavailable", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Return to dashboard", exact: true })).toBeVisible();
});

Then("I see no linked account details, role assignments, grant form or revoke controls", async ({ page }) => {
  const main = page.getByRole("main");
  await expect(page.getByRole("heading", { name: "Active assignments", exact: true })).toHaveCount(0);
  await expect(main.getByRole("listitem")).toHaveCount(0);
  await expect(main.getByText(samRiveraEmail, { exact: true })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Grant a role", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Grant role", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Revoke / })).toHaveCount(0);
  await expect(page.getByLabel("Linked workforce account ID", { exact: true })).toHaveCount(0);
});

Given("I have been denied access to workspace roles in {string}", async ({ page, dashboardAcceptanceScenario }, arg1: string) => {
  await page.goto(new URL("/settings/workspace-roles", dashboardAcceptanceScenario.url).toString());
  await expect(page.getByRole("heading", { name: "Workspace roles unavailable", exact: true })).toBeVisible();
  expect(arg1).toBe("Harbor Works");
});

When("I follow the return link from the role access message", async ({ page }) => {
  await page.getByRole("link", { name: "Return to dashboard", exact: true }).click();
});

Then("I reach my dashboard in {string} without signing in again", async ({ page, dashboardAcceptanceScenario }, arg1: string) => {
  expect(arg1).toBe("Harbor Works");
  await expect(page).toHaveURL(/\/dashboard(?:\?|$)/);
  expect(new URL(page.url()).host).toBe(new URL(dashboardAcceptanceScenario.url).host);
  await expect(page.getByRole("heading", { name: "My dashboard", exact: true })).toBeVisible();
});

Then("I see my work profile without workspace administration actions", async ({ page }) => {
  await expect(page.getByRole("heading", { name: "My work profile", exact: true })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Dashboard navigation" }).getByRole("link", { name: "Workspace roles", exact: true })).toHaveCount(0);
});

Given("the linked employee {string} has no equipment reviewer role in {string}", async ({ dashboardAcceptanceScenario }, arg1: string, arg2: string) => {
  expect(arg1).toBe("Sam Rivera");
  expect(arg2).toBe("Harbor Works");
  const samRiveraId = await dashboardAcceptanceScenario.seedLinkedRoleMember(samRiveraEmail);
  const owner = dashboardAcceptanceScenario.owner;
  const wyatt = dashboardAcceptanceScenario.wyatt;
  if (!owner || !wyatt) throw new Error("The workspace role fixture is not provisioned");
  const assignments = await wyatt.modules.access.listWorkspaceRoleAssignments(owner, {});
  expect(assignments).toMatchObject({ ok: true });
  if (assignments.ok) expect(assignments.value).not.toContainEqual(expect.objectContaining({
    targetPrincipalId: samRiveraId,
    roleId: "equipment-reviewer",
  }));
});

When("I submit a request to grant {string} the equipment reviewer role directly", async ({ dashboardAcceptanceScenario }, arg1: string) => {
  expect(arg1).toBe("Sam Rivera");
  const actor = dashboardAcceptanceScenario.actor;
  const wyatt = dashboardAcceptanceScenario.wyatt;
  if (!actor || !wyatt) throw new Error("The workspace role fixture is not provisioned");
  const result = await wyatt.modules.access.grantWorkspaceRole(actor, {
    targetPrincipalId: requireSamRiveraPrincipalId(dashboardAcceptanceScenario),
    roleId: "equipment-reviewer",
  });
  expect(result).toMatchObject({ ok: false, error: { code: "forbidden" } });
  expect(result).not.toHaveProperty("value");
});

Then("the role change is denied without disclosing any assignments", async ({ page, dashboardAcceptanceScenario }) => {
  if (!dashboardAcceptanceScenario.owner || !dashboardAcceptanceScenario.wyatt) throw new Error("The workspace role fixture is not provisioned");
  const assignments = await dashboardAcceptanceScenario.wyatt.modules.access.listWorkspaceRoleAssignments(dashboardAcceptanceScenario.actor!, {});
  expect(assignments).toMatchObject({ ok: false, error: { code: "forbidden" } });
  expect(assignments).not.toHaveProperty("value");
  const unavailable = page.getByRole("heading", { name: "Workspace roles unavailable", exact: true });
  if (new URL(page.url()).searchParams.get("status") === "denied") await expect(unavailable).toBeVisible();
  else await expect(unavailable).toHaveCount(0);
});

Then("an authorized administrator still sees no equipment reviewer grant for {string}", async ({ dashboardAcceptanceScenario }, arg1: string) => {
  expect(arg1).toBe("Sam Rivera");
  const wyatt = dashboardAcceptanceScenario.wyatt;
  if (!wyatt) throw new Error("The workspace role fixture is not provisioned");
  const admin = await dashboardAcceptanceScenario.workspaceAdministratorContext();
  const assignments = await wyatt.modules.access.listWorkspaceRoleAssignments(admin, {});
  expect(assignments).toMatchObject({ ok: true });
  if (assignments.ok) expect(assignments.value).not.toContainEqual(expect.objectContaining({
    targetPrincipalId: requireSamRiveraPrincipalId(dashboardAcceptanceScenario),
    roleId: "equipment-reviewer",
  }));
});

Given("the linked employee {string} holds the equipment reviewer role in {string}", async ({ dashboardAcceptanceScenario }, arg1: string, arg2: string) => {
  expect(arg1).toBe("Sam Rivera");
  expect(arg2).toBe("Harbor Works");
  const owner = dashboardAcceptanceScenario.owner;
  const wyatt = dashboardAcceptanceScenario.wyatt;
  if (!owner || !wyatt) throw new Error("The workspace role fixture is not provisioned");
  const samRiveraId = await dashboardAcceptanceScenario.seedLinkedRoleMember(samRiveraEmail);
  const grant = await wyatt.modules.access.grantWorkspaceRole(owner, {
    targetPrincipalId: samRiveraId,
    roleId: "equipment-reviewer",
  });
  expect(grant).toMatchObject({ ok: true, value: true });
});

When("I submit a request to revoke the equipment reviewer role from {string} directly", async ({ dashboardAcceptanceScenario }, arg1: string) => {
  expect(arg1).toBe("Sam Rivera");
  const actor = dashboardAcceptanceScenario.actor;
  const wyatt = dashboardAcceptanceScenario.wyatt;
  if (!actor || !wyatt) throw new Error("The workspace role fixture is not provisioned");
  const result = await wyatt.modules.access.revokeWorkspaceRole(actor, {
    targetPrincipalId: requireSamRiveraPrincipalId(dashboardAcceptanceScenario),
    roleId: "equipment-reviewer",
  });
  expect(result).toMatchObject({ ok: false, error: { code: "forbidden" } });
  expect(result).not.toHaveProperty("value");
});

Then("an authorized administrator still sees the active equipment reviewer grant for {string}", async ({ dashboardAcceptanceScenario }, arg1: string) => {
  expect(arg1).toBe("Sam Rivera");
  const wyatt = dashboardAcceptanceScenario.wyatt;
  if (!wyatt) throw new Error("The workspace role fixture is not provisioned");
  const admin = await dashboardAcceptanceScenario.workspaceAdministratorContext();
  const assignments = await wyatt.modules.access.listWorkspaceRoleAssignments(admin, {});
  expect(assignments).toMatchObject({ ok: true });
  if (assignments.ok) expect(assignments.value).toContainEqual(expect.objectContaining({
    targetPrincipalId: requireSamRiveraPrincipalId(dashboardAcceptanceScenario),
    roleId: "equipment-reviewer",
  }));
});

Given("I have opened workspace roles with permission to manage {string}", async ({ page, authScenario, dashboardAcceptanceScenario }, arg1: string) => {
  expect(arg1).toBe("Harbor Works");
  await dashboardAcceptanceScenario.signInAsInitialAdministrator(page, authScenario, arg1);
  await dashboardAcceptanceScenario.seedLinkedRoleMember("secondary-admin@example.test");
  await dashboardAcceptanceScenario.grantRoleToMember("secondary-admin@example.test", "workspace-admin");
  await page.goto(new URL("/settings/workspace-roles", dashboardAcceptanceScenario.url).toString());
  await expect(page.getByRole("heading", { name: "Workspace roles", exact: true })).toBeVisible();
});

Given("I have selected an active equipment reviewer grant for {string} to revoke", async ({ page, dashboardAcceptanceScenario }, arg1: string) => {
  expect(arg1).toBe("Sam Rivera");
  await dashboardAcceptanceScenario.seedLinkedRoleMember("sam-rivera@example.test");
  await dashboardAcceptanceScenario.grantRoleToMember("sam-rivera@example.test", "equipment-reviewer");
  await page.reload();
  await expect(page.getByRole("button", {
    name: "Revoke Equipment reviewer from sam-rivera@example.test",
    exact: true,
  })).toBeVisible();
});

Given("I lose permission to manage roles while the panel is open", async ({ dashboardAcceptanceScenario }) => {
  await dashboardAcceptanceScenario.revokeRole("workspace-admin");
});

When("I submit the revocation from the open panel", async ({ page }) => {
  const submitted = page.waitForURL((url) => url.searchParams.get("status") === "denied");
  await page.getByRole("button", {
    name: "Revoke Equipment reviewer from sam-rivera@example.test",
    exact: true,
  }).click();
  await submitted;
  await page.reload();
});

Given("I can manage roles in {string} but have only employee access in {string}", async ({ page, authScenario, dashboardAcceptanceScenario }, arg1: string, arg2: string) => {
  expect(arg1).toBe("Harbor Works");
  expect(arg2).toBe("Pine Studio");
  await dashboardAcceptanceScenario.signInAsInitialAdministrator(page, authScenario, arg1);
  await dashboardAcceptanceScenario.createWorkspaceForCurrentUser(arg2);
});

When("I return to workspace roles in {string}", async ({ page, dashboardAcceptanceScenario }, arg1: string) => {
  await dashboardAcceptanceScenario.openWorkspace(page, arg1);
  await page.goto(new URL("/settings/workspace-roles", page.url()).toString());
});

Then("I can manage the assignments for {string} alone", async ({ page, dashboardAcceptanceScenario }, arg1: string) => {
  expect(arg1).toBe("Harbor Works");
  expect(new URL(page.url()).host).toBe(new URL(dashboardAcceptanceScenario.url).host);
  await expect(page.getByRole("heading", { name: "Workspace roles", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Grant a role", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Active assignments", exact: true })).toBeVisible();
});
