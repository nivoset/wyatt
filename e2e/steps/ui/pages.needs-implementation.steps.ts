import { expect } from '@playwright/test';
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { Given, When, Then } from '../../support/fixtures';

// page-content.feature
const configuredWebBaseURL = () => process.env.BASE_URL ?? process.env.WYATT_WEB_URL ?? 'http://localhost:3100';

When("I open a valid, unused candidate offer link", async ({ page, recruitingScenario }) => {
  await recruitingScenario.prepareApprovedOffer();
  await recruitingScenario.sendApprovedOffer();
  const link = recruitingScenario.candidateOfferLink;
  if (!link) throw new Error("The recruiting scenario did not deliver a candidate offer link");
  const destination = new URL(link);
  const baseDomain = process.env.WYATT_ORGANIZATION_BASE_DOMAIN ?? "test.localhost";
  if (!destination.hostname.endsWith(`.${baseDomain}`)) {
    throw new Error("The recruiting fixture returned an unexpected candidate-offer host");
  }
  const workspaceSlug = destination.hostname.split(".")[0];
  const webBaseURL = new URL(configuredWebBaseURL());
  destination.protocol = webBaseURL.protocol;
  destination.hostname = `${workspaceSlug}.${baseDomain}`;
  destination.port = process.env.PORT ?? webBaseURL.port;
  await page.goto(destination.toString());
});

Then("I see the offer title, its document text, and the UTC response deadline", async ({ page }) => {
  await expect(page.getByRole("heading", { name: "Employment offer: People Operations Manager", exact: true })).toBeVisible();
  await expect(page.locator("pre")).toHaveText([
    "Role: People Operations Manager",
    "Location: Denver, Colorado",
    "Annual salary: USD 128,000",
    "Start date: 2026-02-02",
    "Employment type: Full-time",
  ].join("\n"));
  await expect(page.getByText(/January 8, 2030 \(UTC\)/)).toBeVisible();
});

Then("I can choose Accept offer, Decline offer, or Request changes", async ({ page }) => {
  for (const response of ["Accept offer", "Decline offer", "Request changes"]) {
    await expect(page.getByRole("button", { name: response, exact: true })).toBeVisible();
  }
});

When("I open the candidate offer response confirmation page", async ({ page }) => {
  await page.goto("/candidate-offer/responded");
});

Then("I see the heading {string}", async ({ page }, arg1: string) => {
  await expect(page.getByRole("heading", { name: arg1, exact: true })).toBeVisible();
});

Then("I see that my response has been recorded and I may close the page", async ({ page }) => {
  await expect(page.getByText("Your response has been recorded. You may close this page.", { exact: true })).toBeVisible();
});

When("I open the candidate offer unavailable page", async ({ page }) => {
  await page.goto("/candidate-offer/unavailable");
});

Then("I am told the link is invalid, expired, or already used and to contact the recruiter", async ({ page }) => {
  await expect(page.getByText("This offer link is invalid, expired, or already used. Contact the recruiter for help.", { exact: true })).toBeVisible();
});

When("I open the login page without an invitation email verification prompt", async ({ page }) => {
  await page.goto("/login");
});

Then("I see the heading {string} and a prompt to choose a provider", async ({ page }, arg1: string) => {
  await expect(page.getByRole("heading", { name: arg1, exact: true })).toBeVisible();
  await expect(page.getByText("Choose a provider to create your account.", { exact: true })).toBeVisible();
});

Then("I see a sign-up button for each configured provider", async ({ page }) => {
  for (const provider of ["GitHub", "Discord"]) {
    await expect(page.getByRole("button", { name: `Sign up with ${provider}`, exact: true })).toBeVisible();
  }
});

Given("I am signed in with a verified contact email for a workspace", async ({ page, authScenario, dashboardAcceptanceScenario }) => {
  await dashboardAcceptanceScenario.signIn(page, authScenario, "employee");
});

Given("my contractor membership has not yet been prepared", async ({ dashboardAcceptanceScenario }) => {
  const actor = dashboardAcceptanceScenario.actor;
  const wyatt = dashboardAcceptanceScenario.wyatt;
  if (!actor || !wyatt) throw new Error("The verified workspace account has not been provisioned");
  const membership = await wyatt.modules.access.getContractorMembership(actor, {});
  expect(membership).toMatchObject({ ok: false, error: { code: "not_found" } });
});

When("I open contractor onboarding", async ({ page, dashboardAcceptanceScenario }) => {
  await page.goto(new URL("/onboarding/contractor", dashboardAcceptanceScenario.url).toString());
});

Then("I see {string}", async ({ page }, arg1: string) => {
  await expect(page.getByRole("heading", { name: arg1, exact: true })).toBeVisible();
  // Step: Then I see "Contractor access is being prepared"
  // From: e2e/features/pages/page-content.feature:34:5
});

Then("I see that Wyatt is checking my invitation access", async ({ page }) => {
  await expect(page.getByText("Checking your contractor invitation access…", { exact: true })).toBeVisible();
});

Given("I am signed in to Wyatt", async ({ authScenario }) => {
  await authScenario.useMatchingVerifiedEmail();
  await authScenario.signUpWithProvider("development-github");
});

When("I open organization onboarding", async ({ page }) => {
  await page.goto(new URL("/onboarding/organization", page.url()).toString());
});

Then("I see {string} and my signed-in email", async ({ page }, arg1: string) => {
  await expect(page.getByRole("heading", { name: arg1, exact: true })).toBeVisible();
  await expect(page.getByText(/^Signed in as .+@.+$/)).toBeVisible();
});

Then("I see choices to create a new organization or join an existing organization", async ({ page }) => {
  await expect(page.getByLabel(/Create a new organization/)).toBeVisible();
  await expect(page.getByLabel(/Join an existing organization/)).toBeVisible();
});

Given("I am signed in with a verified contact email", async ({ authScenario }) => {
  await authScenario.useMatchingVerifiedEmail();
  await authScenario.signUpWithProvider("development-github");
});

When("I open the create organization page", async ({ page }) => {
  await page.goto(new URL("/onboarding/organization/create", page.url()).toString());
});

Then("I see required fields for workspace name and primary operating jurisdiction", async ({ page }) => {
  await expect(page.getByLabel("Workspace name")).toHaveAttribute("required", "");
  await expect(page.getByLabel("Primary operating jurisdiction")).toHaveAttribute("required", "");
});

When("I open the join organization page", async ({ page }) => {
  await page.goto(new URL("/onboarding/organization/join", page.url()).toString());
});

Then("I am told that a valid invitation is required and shown a link to choose another organization path", async ({ page }) => {
  await expect(page.getByText(/A valid invitation is required to join an organization/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Choose another organization path", exact: true })).toHaveAttribute("href", "/onboarding/organization");
});

When("I open the root page on a public host", async ({ page }) => {
  await page.goto("/");
});

Then("I see {string}, {string}, {string} and {string}", async ({ page }, arg1: string, arg2: string, arg3: string, arg4: string) => {
  for (const label of [arg1, arg2, arg3, arg4]) await expect(page.getByRole("link", { name: label, exact: true }).first()).toBeVisible();
});

When("I open the root page on a workspace host as its initial administrator", async ({ page, authScenario, dashboardAcceptanceScenario }) => {
  await dashboardAcceptanceScenario.signInAsInitialAdministrator(page, authScenario);
});

Then("I see the workspace name and primary operating jurisdiction", async ({ page }) => {
  await expect(page.getByRole("heading", { name: "Harbor Works", exact: true })).toBeVisible();
  await expect(page.locator("#workspace-jurisdiction").locator(".."))
    .toContainText("Ontario, Canada");
});

Then("I see that I am the initial administrator", async ({ page }) => {
  await expect(page.getByText("You are the initial administrator.", { exact: true })).toBeVisible();
});

Then("I see {string} and {string}", async ({ page }, arg1: string, arg2: string) => {
  await expect(page.getByRole("link", { name: arg1, exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: arg2, exact: true })).toBeVisible();
});

Given("I am signed in and open connected accounts", async ({ page, authScenario }) => {
  await authScenario.useMatchingVerifiedEmail();
  await authScenario.signUpWithProvider("development-github");
  await page.goto(new URL("/settings/connected-accounts", page.url()).toString());
});

Then("I see each configured provider marked connected or not connected, with a link action for unconnected providers", async ({ page }) => {
  const rows = page.locator("main ul li");
  await expect(rows).toHaveCount(2);
  await expect(rows.filter({ hasText: "GitHub connected" })).toHaveCount(1);
  await expect(rows.filter({ hasText: "Discord not connected" })).toHaveCount(1);
  for (const row of await rows.all()) {
    const status = await row.locator("span").innerText();
    expect(status).toMatch(/\b(?:not connected|connected)$/);
    if (status.endsWith("not connected")) {
      const provider = status.replace(/ not connected$/, "");
      await expect(row.getByRole("button", { name: `Link ${provider}`, exact: true })).toBeVisible();
    } else {
      await expect(row.getByRole("button", { name: /^Link / })).toHaveCount(0);
    }
  }
});

Then("I see a link to organization setup and a sign-out action", async ({ page }) => {
  await expect(page.getByRole("link", { name: "Continue to organization setup", exact: true })).toHaveAttribute("href", "/onboarding/organization");
  await expect(page.getByRole("button", { name: "Sign out", exact: true })).toBeVisible();
});

Given("I am signed in with an employee profile for a designer in Leeds", async ({ page, authScenario, dashboardAcceptanceScenario }) => {
  await dashboardAcceptanceScenario.signIn(page, authScenario, "employee", {
    jobTitle: "Designer",
    workLocation: "Leeds, United Kingdom",
    occupation: "Designer",
  });
});

Given("I can view my own time-off requests but cannot review equipment requests", async ({ dashboardAcceptanceScenario }) => {
  expect(dashboardAcceptanceScenario.actor?.principal.permissions).toContain("timekeeping.time_away.read.own");
  expect(dashboardAcceptanceScenario.actor?.principal.permissions).not.toContain("procurement.request.read_assigned");
});

When("I open the dashboard on its workspace host", async ({ page, dashboardAcceptanceScenario }) => {
  await dashboardAcceptanceScenario.open(page);
});

Then("{string} shows my designer job title and Leeds work location", async ({ page }, arg1: string) => {
  const profile = page.getByRole("region", { name: arg1, exact: true });
  await expect(profile.getByText("Designer", { exact: true })).toBeVisible();
  await expect(profile.getByText("Leeds, United Kingdom", { exact: true })).toBeVisible();
});

Then("I see {string} and a link to {string}", async ({ page }, arg1: string, arg2: string) => {
  await expect(page.getByRole("heading", { name: arg1, exact: true })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Dashboard navigation" }).getByRole("link", { name: arg2, exact: true })).toBeVisible();
});

Then("I do not see an equipment approval queue", async ({ page }) => {
  await expect(page.getByRole("heading", { name: "Equipment approval queue", exact: true })).toHaveCount(0);
});

When("I open the tracking page", async ({ page }) => {
  await page.goto("/tracking");
});

Then("I see a link back to public home, the {string} heading, and the number of specified domain areas", async ({ page }, arg1: string) => {
  const areas = (await readdir(path.join(process.cwd(), "e2e/features"), { withFileTypes: true }))
    .filter((item) => item.isDirectory() && !item.name.startsWith("."));
  await expect(page.getByRole("link", { name: "Back to public home" })).toHaveAttribute("href", "/");
  await expect(page.getByRole("heading", { name: arg1, exact: true })).toBeVisible();
  await expect(page.getByText(`${areas.length} domain areas specified. Pick one to start building.`, { exact: true })).toBeVisible();
});

Then("I see one card per domain area listing its feature names", async ({ page }) => {
  const areas = (await readdir(path.join(process.cwd(), "e2e/features"), { withFileTypes: true }))
    .filter((item) => item.isDirectory() && !item.name.startsWith("."));
  const cards = page.locator("main > ul > li");
  await expect(cards).toHaveCount(areas.length);
  for (const area of areas) {
    const featureFiles = (await readdir(path.join(process.cwd(), "e2e/features", area.name))).filter((file) => file.endsWith(".feature"));
    const acronyms = new Set(["hr", "erp"]);
    const title = area.name.split("-").map((word, index) => acronyms.has(word) ? word.toUpperCase() : word === "and" ? "&" : index === 0 ? word[0].toUpperCase() + word.slice(1) : word).join(" ");
    const card = cards.filter({ has: page.getByRole("heading", { name: title, exact: true }) });
    await expect(card).toHaveCount(1);
    for (const feature of featureFiles) await expect(card).toContainText(feature.replace(/\.feature$/, ""));
  }
});

Then("I see the Primary, Secondary, Ghost and Danger sample buttons", async ({ page }) => {
  for (const name of ["Primary", "Secondary", "Ghost", "Danger"]) {
    await expect(page.getByRole("button", { name, exact: true })).toBeVisible();
  }
});

When("I open the demo page without an account", async ({ page }) => {
  await page.goto("/demo");
});

Then("I see the heading {string} and the sample-data introduction", async ({ page }, arg1: string) => {
  await expect(page.getByRole("heading", { name: arg1, exact: true })).toBeVisible();
  await expect(page.getByText(/Follow a time-off request from employee to manager.*No account needed\./)).toBeVisible();
});

Then("I see the Harbor Works walkthrough with a {string} group and time-off request status", async ({ page }, arg1: string) => {
  await expect(page.getByRole("region", { name: "Harbor Works demo" })).toBeVisible();
  await expect(page.getByRole("group", { name: arg1, exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Time-off request status", exact: true })).toBeVisible();
  await expect(page.getByRole("status")).toHaveText("Not submitted");
});

When("I open the products page", async ({ page }) => {
  await page.goto("/products");
});

Then("I see {string} and links to create a workspace and explore product areas", async ({ page }, arg1: string) => {
  await expect(page.getByRole("heading", { name: arg1, exact: false })).toBeVisible();
  await expect(page.getByRole("link", { name: "Create a workspace" }).first()).toHaveAttribute("href", /\/login\?next=/);
  await expect(page.getByRole("link", { name: "Explore product areas" }).first()).toHaveAttribute("href", "#product-areas");
});

Then("I see People, Work, and Operations, organization-fit examples, the factors affecting cost, and the closing workspace call to action", async ({ page }) => {
  for (const name of ["People", "Work", "Operations", "Small teams", "Mission-led", "Multi-team", "Public service", "Cost guide", "Set a stronger foundation."]) {
    await expect(page.getByText(name, { exact: true }).first()).toBeVisible();
  }
  await expect(page.getByRole("heading", { name: "The real cost is the whole picture.", exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: /Create a workspace/ }).last()).toBeVisible();
});

Given("I am signed in and authorized to manage workspace roles", async ({ page, authScenario, dashboardAcceptanceScenario }) => {
  await dashboardAcceptanceScenario.signInAsInitialAdministrator(page, authScenario);
});

When("I open workspace role settings", async ({ page }) => {
  await page.goto(new URL("/settings/workspace-roles", page.url()).toString());
});

Then("I see {string} and the explanation that roles manage dashboard access for linked accounts", async ({ page }, arg1: string) => {
  await expect(page.getByRole("heading", { name: arg1, exact: true })).toBeVisible();
  await expect(page.getByText("Manage dashboard access for accounts already linked to this workspace.", { exact: true })).toBeVisible();
});

Then("I see fields for a linked workforce account ID and a role under {string}", async ({ page }, arg1: string) => {
  const form = page.locator("section[aria-labelledby='grant-role-heading']");
  await expect(page.getByRole("heading", { name: arg1, exact: true })).toBeVisible();
  await expect(form.getByLabel("Linked workforce account ID")).toBeVisible();
  await expect(form.getByLabel("Role")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Active assignments", exact: true })).toBeVisible();
});

// customizable-dashboard.feature

function widgetId(name: string): string {
  const id = new Map([
    ["My work profile", "my-work-profile"],
    ["My time off", "my-time-off"],
    ["Equipment approval queue", "equipment-review-queue"],
  ]).get(name);
  if (!id) throw new Error(`Unsupported dashboard widget: ${name}`);
  return id;
}

function widgetPermission(name: string): string | undefined {
  const permissions = new Map<string, string | undefined>([
    ["My work profile", undefined],
    ["My time off", "timekeeping.time_away.read.own"],
    ["Equipment approval queue", "procurement.request.read_assigned"],
  ]);
  if (!permissions.has(name)) throw new Error(`Unsupported dashboard widget: ${name}`);
  return permissions.get(name);
}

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

// workspace-navigation.feature

Given("my verified employee account has dashboard access in {string} without administrator access", async ({ page, authScenario, dashboardAcceptanceScenario }, arg1: string) => {
  expect(arg1).toBe("Harbor Works");
  await dashboardAcceptanceScenario.signIn(page, authScenario, "employee");
});

Given("I have no active session or pending invitation", async ({ page, authScenario }) => {
  await authScenario.signOut();
  await expect(page.getByRole("heading", { name: "My dashboard", exact: true })).toHaveCount(0);
});

When("I visit the {string} dashboard and follow its sign-in link", async ({ page, dashboardAcceptanceScenario }, arg1: string) => {
  expect(arg1).toBe("Harbor Works");
  await page.goto(dashboardAcceptanceScenario.url);
  await page.getByRole("link", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/login(?:\?|$)/);
});

When("I finish signing in with my employee account", async ({ authScenario }) => {
  await authScenario.completeWorkspaceProviderSignIn();
});

Given("I am reviewing an assigned equipment request in {string} as a non-administrator", async ({ page, authScenario, dashboardAcceptanceScenario }, arg1: string) => {
  expect(arg1).toBe("Harbor Works");
  await dashboardAcceptanceScenario.signIn(page, authScenario, "equipment-reviewer");
  await dashboardAcceptanceScenario.seedAssignedEquipmentRequest(arg1, "laptop", dashboardAcceptanceScenario.actor!.principal.id);
  await page.reload();
  await page.getByRole("link", { name: "1 × laptop", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Equipment request details", exact: true })).toBeVisible();
});

When("I follow {string} from the request details", async ({ page }, arg1: string) => {
  await page.getByRole("link", { name: arg1, exact: true }).click();
});

Then("I return to my {string} dashboard with the equipment queue in view", async ({ page }, arg1: string) => {
  expect(arg1).toBe("Harbor Works");
  await expect(page).toHaveURL(/\/dashboard(?:\?|$)/);
  await expect(page.getByRole("heading", { name: "Equipment approval queue", exact: true })).toBeVisible();
});

Then("the request is still awaiting my review", async ({ page }) => {
  await expect(page.getByRole("link", { name: "1 × laptop", exact: true })).toBeVisible();
  await expect(page.getByText("Awaiting approval", { exact: true })).toBeVisible();
});

Then("I have no access to workspace role management", async ({ page, dashboardAcceptanceScenario }) => {
  await page.goto(new URL("/settings/workspace-roles", dashboardAcceptanceScenario.url).toString());
  await expect(page.getByRole("heading", { name: "Workspace roles unavailable", exact: true })).toBeVisible();
});

Given("I am the initial administrator viewing the {string} overview", async ({ page, authScenario, dashboardAcceptanceScenario }, arg1: string) => {
  expect(arg1).toBe("Harbor Works");
  await dashboardAcceptanceScenario.signInAsInitialAdministrator(page, authScenario, arg1);
});

When("I follow {string} from the overview", async ({ page }, arg1: string) => {
  await page.getByRole("link", { name: arg1, exact: true }).click();
});

Then("I see active role assignments for {string}", async ({ page }, arg1: string) => {
  expect(arg1).toBe("Harbor Works");
  await expect(page.getByRole("heading", { name: "Workspace roles", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Active assignments", exact: true })).toBeVisible();
});

When("I follow {string} from workspace roles", async ({ page }, arg1: string) => {
  await page.getByRole("navigation", { name: "Workspace navigation" }).getByRole("link", { name: arg1, exact: true }).click();
});

When("I follow {string} from my administrator dashboard", async ({ page }, arg1: string) => {
  await page.getByRole("link", { name: arg1, exact: true }).click();
});

Then("I see the {string} overview with its jurisdiction and dashboard link", async ({ page }, arg1: string) => {
  await expect(page.getByRole("heading", { name: arg1, exact: true })).toBeVisible();
  await expect(page.getByText("Ontario, Canada", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Open dashboard", exact: true })).toBeVisible();
});

Given("my current account has no access to {string}", async ({ page, authScenario, dashboardAcceptanceScenario }, arg1: string) => {
  expect(arg1).toBe("Harbor Works");
  await dashboardAcceptanceScenario.signIn(page, authScenario, "employee");
  await authScenario.signOut();
  await page.goto(new URL("/", process.env.BETTER_AUTH_URL ?? "http://localhost:3000").toString());
  await authScenario.useFreshProviderPersona();
  await authScenario.signUpWithProvider("development-github");
});

When("I follow a saved {string} dashboard link", async ({ page, dashboardAcceptanceScenario }, arg1: string) => {
  expect(arg1).toBe("Harbor Works");
  await page.goto(dashboardAcceptanceScenario.url);
  await expect(page.getByRole("heading", { name: "Workspace access unavailable", exact: true })).toBeVisible();
});

Then("I see that access is unavailable without any workspace records or counts", async ({ page }) => {
  await expect(page.getByText("Wyatt could not verify your access to this dashboard.", { exact: true })).toBeVisible();
  await expect(page.getByText("Harbor Works", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "My work profile", exact: true })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Equipment approval queue", exact: true })).toHaveCount(0);
});

Then("I can switch accounts from the access message", async ({ page }) => {
  await expect(page.getByRole("button", { name: "Switch account", exact: true })).toBeVisible();
});

When("I sign in with a verified employee account linked to {string}", async ({ page, authScenario }, arg1: string) => {
  expect(arg1).toBe("Harbor Works");
  await page.getByRole("button", { name: "Switch account", exact: true }).click();
  await expect(page).toHaveURL(/\/login(?:\?|$)/);
  await authScenario.restorePrimaryProviderPersona();
  await authScenario.completeWorkspaceProviderSignIn();
});

Then("I reach that employee's {string} dashboard", async ({ page }, arg1: string) => {
  expect(arg1).toBe("Harbor Works");
  await expect(page.getByRole("heading", { name: "My dashboard", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "My work profile", exact: true })).toBeVisible();
});

Given("I have a valid unused contractor invitation for {string}", async ({ authScenario, contractorInvitationScenario }, arg1: string) => {
  expect(arg1).toBe("Harbor Works");
  await contractorInvitationScenario.prepareValidInvitation(authScenario.getMatchingVerifiedProviderEmail());
});

When("I follow the invitation and sign in with its matching verified email", async ({ page, authScenario, contractorInvitationScenario }) => {
  await page.goto(contractorInvitationScenario.getPreparedInvitationLink());
  await authScenario.authenticateWithProviderFromCurrentWorkspace();
  await contractorInvitationScenario.waitForInvitedMembership(authScenario.getProviderUserId());
  await page.reload();
});

Then("I reach the invited contractor onboarding in {string}", async ({ page }, arg1: string) => {
  expect(arg1).toBe("Harbor Works");
  await expect(page.getByRole("heading", { name: "Contractor onboarding", exact: true })).toBeVisible();
});

When("I follow {string} from contractor onboarding", async ({ page }, arg1: string) => {
  await page.getByRole("link", { name: arg1, exact: true }).click();
});

Then("I see my engagement in {string} without administrator actions", async ({ page }, arg1: string) => {
  expect(arg1).toBe("Harbor Works");
  await expect(page.getByRole("heading", { name: "My dashboard", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Contractor onboarding", exact: true })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Dashboard navigation" }).getByRole("link", { name: "Workspace roles", exact: true })).toHaveCount(0);
});

Then("I can return to that engagement through {string}", async ({ page }, arg1: string) => {
  await page.getByRole("navigation", { name: "Dashboard navigation" }).getByRole("link", { name: arg1, exact: true }).click();
  await expect(page.getByRole("heading", { name: "Contractor onboarding", exact: true })).toBeVisible();
});

Given("I am using the line manager test account on the sample dashboard", async ({ page }) => {
  const origin = new URL(configuredWebBaseURL());
  origin.hostname = "localhost";
  await page.goto(new URL("/login", origin).toString());
  await page.getByRole("button", { name: "Line manager", exact: true }).click();
  await expect(page.getByText("Role: Line manager", { exact: true })).toBeVisible();
});

When("I follow {string} using the keyboard", async ({ page }, arg1: string) => {
  const link = page.getByRole("navigation", { name: "Dashboard navigation" }).getByRole("link", { name: arg1, exact: true });
  await link.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#sample-work$/);
});

Then("I can tell that the listed requests are examples", async ({ page }) => {
  await expect(page.getByText("Sample data", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Sample work", exact: true })).toBeVisible();
});

Then("the preview offers no action that changes a live request", async ({ page }) => {
  const sampleWork = page.locator("#sample-work");
  await expect(sampleWork.getByRole("button")).toHaveCount(0);
  await expect(sampleWork.getByRole("link")).toHaveCount(0);
});

When("I follow the time-off demo link from the preview", async ({ page }) => {
  await page.getByRole("link", { name: "Time-off demo", exact: true }).click();
  await expect(page.getByRole("region", { name: "Harbor Works demo" })).toBeVisible();
});

Then("I can submit a sample request and switch to the manager view", async ({ page }) => {
  await page.getByRole("button", { name: "Submit sample request", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Awaiting review");
  await page.getByRole("button", { name: "Switch to manager view", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Team time-off requests", exact: true })).toBeVisible();
});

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
  await expect(page.getByRole("heading", { name: "Active assignments", exact: true })).toHaveCount(0);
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
  const owner = dashboardAcceptanceScenario.owner;
  const wyatt = dashboardAcceptanceScenario.wyatt;
  if (!owner || !wyatt) throw new Error("The workspace role fixture is not provisioned");
  const assignments = await wyatt.modules.access.listWorkspaceRoleAssignments(owner, {});
  expect(assignments).toMatchObject({ ok: true });
  if (assignments.ok) expect(assignments.value).not.toContainEqual(expect.objectContaining({
    targetPrincipalId: dashboardAcceptanceScenario.peer().id,
    roleId: "equipment-reviewer",
  }));
});

When("I submit a request to grant {string} the equipment reviewer role directly", async ({ dashboardAcceptanceScenario }, arg1: string) => {
  expect(arg1).toBe("Sam Rivera");
  const actor = dashboardAcceptanceScenario.actor;
  const wyatt = dashboardAcceptanceScenario.wyatt;
  if (!actor || !wyatt) throw new Error("The workspace role fixture is not provisioned");
  const result = await wyatt.modules.access.grantWorkspaceRole(actor, {
    targetPrincipalId: dashboardAcceptanceScenario.peer().id,
    roleId: "equipment-reviewer",
  });
  expect(result).toMatchObject({ ok: false, error: { code: "forbidden" } });
});

Then("the role change is denied without disclosing any assignments", async ({ page, dashboardAcceptanceScenario }) => {
  if (!dashboardAcceptanceScenario.owner || !dashboardAcceptanceScenario.wyatt) throw new Error("The workspace role fixture is not provisioned");
  const assignments = await dashboardAcceptanceScenario.wyatt.modules.access.listWorkspaceRoleAssignments(dashboardAcceptanceScenario.actor!, {});
  expect(assignments).toMatchObject({ ok: false, error: { code: "forbidden" } });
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
    targetPrincipalId: dashboardAcceptanceScenario.roleMemberPrincipalId("sam-rivera@example.test") ?? dashboardAcceptanceScenario.peer().id,
    roleId: "equipment-reviewer",
  }));
});

Given("the linked employee {string} holds the equipment reviewer role in {string}", async ({ dashboardAcceptanceScenario }, arg1: string, arg2: string) => {
  expect(arg1).toBe("Sam Rivera");
  expect(arg2).toBe("Harbor Works");
  const owner = dashboardAcceptanceScenario.owner;
  const wyatt = dashboardAcceptanceScenario.wyatt;
  if (!owner || !wyatt) throw new Error("The workspace role fixture is not provisioned");
  const grant = await wyatt.modules.access.grantWorkspaceRole(owner, {
    targetPrincipalId: dashboardAcceptanceScenario.peer().id,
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
    targetPrincipalId: dashboardAcceptanceScenario.peer().id,
    roleId: "equipment-reviewer",
  });
  expect(result).toMatchObject({ ok: false, error: { code: "forbidden" } });
});

Then("an authorized administrator still sees the active equipment reviewer grant for {string}", async ({ dashboardAcceptanceScenario }, arg1: string) => {
  expect(arg1).toBe("Sam Rivera");
  const wyatt = dashboardAcceptanceScenario.wyatt;
  if (!wyatt) throw new Error("The workspace role fixture is not provisioned");
  const admin = await dashboardAcceptanceScenario.workspaceAdministratorContext();
  const assignments = await wyatt.modules.access.listWorkspaceRoleAssignments(admin, {});
  expect(assignments).toMatchObject({ ok: true });
  if (assignments.ok) expect(assignments.value).toContainEqual(expect.objectContaining({
    targetPrincipalId: dashboardAcceptanceScenario.roleMemberPrincipalId("sam-rivera@example.test") ?? dashboardAcceptanceScenario.peer().id,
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

// leave.feature

Given("I am reviewing my assigned time-off requests as a line manager in {string}", async ({}, arg1: string) => {
  // Step: Given I am reviewing my assigned time-off requests as a line manager in "Harbor Works"
  // From: e2e/features/pages/leave.feature:7:5
  throw new Error("Needs implementation");
});

Given("{string} and {string} both requested paid time off for April 12 and 13, 2027", async ({}, arg1: string, arg2: string) => {
  // Step: And "Avery Chen" and "Sam Rivera" both requested paid time off for April 12 and 13, 2027
  // From: e2e/features/pages/leave.feature:8:5
  throw new Error("Needs implementation");
});

Given("both requests are assigned to me while a third is assigned to another manager", async ({}) => {
  // Step: And both requests are assigned to me while a third is assigned to another manager
  // From: e2e/features/pages/leave.feature:9:5
  throw new Error("Needs implementation");
});

When("I open the assigned time-off queue on my dashboard", async ({}) => {
  // Step: When I open the assigned time-off queue on my dashboard
  // From: e2e/features/pages/leave.feature:10:5
  throw new Error("Needs implementation");
});

Then("I see separate pending requests labeled {string} and {string} for those dates", async ({}, arg1: string, arg2: string) => {
  // Step: Then I see separate pending requests labeled "Avery Chen" and "Sam Rivera" for those dates
  // From: e2e/features/pages/leave.feature:11:5
  throw new Error("Needs implementation");
});

Then("I do not see requests assigned to a different manager", async ({}) => {
  // Step: And I do not see requests assigned to a different manager
  // From: e2e/features/pages/leave.feature:12:5
  throw new Error("Needs implementation");
});

When("I open the request for {string}", async ({}, arg1: string) => {
  // Step: When I open the request for "Avery Chen"
  // From: e2e/features/pages/leave.feature:13:5
  throw new Error("Needs implementation");
});

Then("the pending request identifies {string}, paid time off and April 12 and 13, 2027", async ({}, arg1: string) => {
  // Step: Then the pending request identifies "Avery Chen", paid time off and April 12 and 13, 2027
  // From: e2e/features/pages/leave.feature:14:5
  throw new Error("Needs implementation");
});

When("I approve Avery's request", async ({}) => {
  // Step: When I approve Avery's request
  // From: e2e/features/pages/leave.feature:15:5
  throw new Error("Needs implementation");
});

Then("I see confirmation that Avery's request was approved", async ({}) => {
  // Step: Then I see confirmation that Avery's request was approved
  // From: e2e/features/pages/leave.feature:16:5
  throw new Error("Needs implementation");
});

Then("only the request for {string} remains in my pending queue", async ({}, arg1: string) => {
  // Step: And only the request for "Sam Rivera" remains in my pending queue
  // From: e2e/features/pages/leave.feature:17:5
  throw new Error("Needs implementation");
});

Given("I am signed in as an employee with paid time-off access", async ({}) => {
  // Step: Given I am signed in as an employee with paid time-off access
  // From: e2e/features/pages/leave.feature:21:5
  throw new Error("Needs implementation");
});

Given("another employee has a pending request for April 12 and 13, 2027", async ({}) => {
  // Step: And another employee has a pending request for April 12 and 13, 2027
  // From: e2e/features/pages/leave.feature:22:5
  throw new Error("Needs implementation");
});

Given("my manager reviews my paid time-off requests", async ({}) => {
  // Step: And my manager reviews my paid time-off requests
  // From: e2e/features/pages/leave.feature:23:5
  throw new Error("Needs implementation");
});

When("I submit a request under {string} for April 12 and 13, 2027", async ({}, arg1: string) => {
  // Step: When I submit a request under "paid-time-off" for April 12 and 13, 2027
  // From: e2e/features/pages/leave.feature:24:5
  throw new Error("Needs implementation");
});

Then("I see my request for those dates awaiting review", async ({}) => {
  // Step: Then I see my request for those dates awaiting review
  // From: e2e/features/pages/leave.feature:25:5
  throw new Error("Needs implementation");
});

When("my manager approves my request", async ({}) => {
  // Step: When my manager approves my request
  // From: e2e/features/pages/leave.feature:26:5
  throw new Error("Needs implementation");
});

When("I return to my employee dashboard", async ({}) => {
  // Step: And I return to my employee dashboard
  // From: e2e/features/pages/leave.feature:27:5
  throw new Error("Needs implementation");
});

Then("I see my April 12 and 13, 2027 request marked approved", async ({}) => {
  // Step: Then I see my April 12 and 13, 2027 request marked approved
  // From: e2e/features/pages/leave.feature:28:5
  throw new Error("Needs implementation");
});

Then("the approved request still shows the {string} policy", async ({}, arg1: string) => {
  // Step: And the approved request still shows the "paid-time-off" policy
  // From: e2e/features/pages/leave.feature:29:5
  throw new Error("Needs implementation");
});

Then("I do not see another employee's request", async ({}) => {
  // Step: And I do not see another employee's request
  // From: e2e/features/pages/leave.feature:30:5
  throw new Error("Needs implementation");
});

Given("I am the assigned approver for a pending paid time-off request", async ({}) => {
  // Step: And I am the assigned approver for a pending paid time-off request
  // From: e2e/features/pages/leave.feature:35:5
  throw new Error("Needs implementation");
});

When("I open that request from my dashboard", async ({}) => {
  // Step: When I open that request from my dashboard
  // From: e2e/features/pages/leave.feature:36:5
  throw new Error("Needs implementation");
});

When("the request is reassigned before I approve it", async ({}) => {
  // Step: And the request is reassigned before I approve it
  // From: e2e/features/pages/leave.feature:37:5
  throw new Error("Needs implementation");
});

When("I try to approve the request", async ({}) => {
  // Step: And I try to approve the request
  // From: e2e/features/pages/leave.feature:38:5
  throw new Error("Needs implementation");
});

Then("I see that Wyatt could not approve the request because it is no longer assigned to me", async ({}) => {
  // Step: Then I see that Wyatt could not approve the request because it is no longer assigned to me
  // From: e2e/features/pages/leave.feature:39:5
  throw new Error("Needs implementation");
});

Then("I do not see confirmation that the request was approved", async ({}) => {
  // Step: And I do not see confirmation that the request was approved
  // From: e2e/features/pages/leave.feature:40:5
  throw new Error("Needs implementation");
});

Then("the request no longer appears in my assigned pending queue", async ({}) => {
  // Step: And the request no longer appears in my assigned pending queue
  // From: e2e/features/pages/leave.feature:41:5
  throw new Error("Needs implementation");
});

Then("the new approver still sees the request awaiting a decision", async ({}) => {
  // Step: And the new approver still sees the request awaiting a decision
  // From: e2e/features/pages/leave.feature:42:5
  throw new Error("Needs implementation");
});

// paperwork.feature

Given("my assigned HR cases are {string} in {string} and {string} in {string}", async ({}, arg1: string, arg2: string, arg3: string, arg4: string) => {
  // Step: Given my assigned HR cases are "Avery Chen" in "Case 41" and "Avery Chen" in "Case 42"
  // From: e2e/features/pages/paperwork.feature:7:5
  throw new Error("Needs implementation");
});

Given("both cases require proof of training while {string} belongs to another reviewer", async ({}, arg1: string) => {
  // Step: And both cases require proof of training while "Case 43" belongs to another reviewer
  // From: e2e/features/pages/paperwork.feature:8:5
  throw new Error("Needs implementation");
});

When("I open my assigned paperwork queue", async ({}) => {
  // Step: When I open my assigned paperwork queue
  // From: e2e/features/pages/paperwork.feature:9:5
  throw new Error("Needs implementation");
});

Then("each in-scope item identifies its starter and case reference", async ({}) => {
  // Step: Then each in-scope item identifies its starter and case reference
  // From: e2e/features/pages/paperwork.feature:10:5
  throw new Error("Needs implementation");
});

Then("I can open {string} directly from its queue entry", async ({}, arg1: string) => {
  // Step: And I can open "Case 42" directly from its queue entry
  // From: e2e/features/pages/paperwork.feature:11:5
  throw new Error("Needs implementation");
});

Then("cases outside my granted scope are absent", async ({}) => {
  // Step: And cases outside my granted scope are absent
  // From: e2e/features/pages/paperwork.feature:12:5
  throw new Error("Needs implementation");
});

Given("I can review the submitted evidence for {string}", async ({}, arg1: string) => {
  // Step: Given I can review the submitted evidence for "Case 42"
  // From: e2e/features/pages/paperwork.feature:16:5
  throw new Error("Needs implementation");
});

Given("{string} has a submitted training certificate and an outstanding safety checklist", async ({}, arg1: string) => {
  // Step: And "Case 42" has a submitted training certificate and an outstanding safety checklist
  // From: e2e/features/pages/paperwork.feature:17:5
  throw new Error("Needs implementation");
});

When("I open {string} from my assigned paperwork queue", async ({}, arg1: string) => {
  // Step: When I open "Case 42" from my assigned paperwork queue
  // From: e2e/features/pages/paperwork.feature:18:5
  throw new Error("Needs implementation");
});

Then("I see the submitted training certificate with its authorized evidence reference", async ({}) => {
  // Step: Then I see the submitted training certificate with its authorized evidence reference
  // From: e2e/features/pages/paperwork.feature:19:5
  throw new Error("Needs implementation");
});

Then("I see the safety checklist listed as outstanding", async ({}) => {
  // Step: And I see the safety checklist listed as outstanding
  // From: e2e/features/pages/paperwork.feature:20:5
  throw new Error("Needs implementation");
});

Then("I see no evidence from another starter's case", async ({}) => {
  // Step: And I see no evidence from another starter's case
  // From: e2e/features/pages/paperwork.feature:21:5
  throw new Error("Needs implementation");
});

Given("my outstanding contractor tasks cover {string} and {string}", async ({}, arg1: string, arg2: string) => {
  // Step: Given my outstanding contractor tasks cover "Site safety" and "Equipment care"
  // From: e2e/features/pages/paperwork.feature:25:5
  throw new Error("Needs implementation");
});

Given("another contractor has a similar task outside my access", async ({}) => {
  // Step: And another contractor has a similar task outside my access
  // From: e2e/features/pages/paperwork.feature:26:5
  throw new Error("Needs implementation");
});

When("I view my contractor checklist", async ({}) => {
  // Step: When I view my contractor checklist
  // From: e2e/features/pages/paperwork.feature:27:5
  throw new Error("Needs implementation");
});

Then("I can distinguish {string} from {string} before opening either task", async ({}, arg1: string, arg2: string) => {
  // Step: Then I can distinguish "Site safety" from "Equipment care" before opening either task
  // From: e2e/features/pages/paperwork.feature:28:5
  throw new Error("Needs implementation");
});

When("I open the {string} task", async ({}, arg1: string) => {
  // Step: When I open the "Site safety" task
  // From: e2e/features/pages/paperwork.feature:29:5
  throw new Error("Needs implementation");
});

Then("I can identify its engagement and assigned document references", async ({}) => {
  // Step: Then I can identify its engagement and assigned document references
  // From: e2e/features/pages/paperwork.feature:30:5
  throw new Error("Needs implementation");
});

Then("the instructions identify where to find {string} using its document reference", async ({}, arg1: string) => {
  // Step: And the instructions identify where to find "Site safety handbook" using its document reference
  // From: e2e/features/pages/paperwork.feature:31:5
  throw new Error("Needs implementation");
});

Then("the task remains outstanding when opened", async ({}) => {
  // Step: And the task remains outstanding when opened
  // From: e2e/features/pages/paperwork.feature:32:5
  throw new Error("Needs implementation");
});

Then("the other contractor's task is absent", async ({}) => {
  // Step: And the other contractor's task is absent
  // From: e2e/features/pages/paperwork.feature:33:5
  throw new Error("Needs implementation");
});

Given("I saved a link to {string} while I was its assigned HR reviewer", async ({}, arg1: string) => {
  // Step: Given I saved a link to "Case 42" while I was its assigned HR reviewer
  // From: e2e/features/pages/paperwork.feature:37:5
  throw new Error("Needs implementation");
});

Given("{string} has since been assigned to someone else", async ({}, arg1: string) => {
  // Step: And "Case 42" has since been assigned to someone else
  // From: e2e/features/pages/paperwork.feature:38:5
  throw new Error("Needs implementation");
});

When("I reopen the saved paperwork link", async ({}) => {
  // Step: When I reopen the saved paperwork link
  // From: e2e/features/pages/paperwork.feature:39:5
  throw new Error("Needs implementation");
});

Then("I see a clear unavailable message without restricted paperwork details", async ({}) => {
  // Step: Then I see a clear unavailable message without restricted paperwork details
  // From: e2e/features/pages/paperwork.feature:40:5
  throw new Error("Needs implementation");
});

Then("I can return to my assigned paperwork queue", async ({}) => {
  // Step: And I can return to my assigned paperwork queue
  // From: e2e/features/pages/paperwork.feature:41:5
  throw new Error("Needs implementation");
});

Then("{string} is absent from that queue", async ({}, arg1: string) => {
  // Step: And "Case 42" is absent from that queue
  // From: e2e/features/pages/paperwork.feature:42:5
  throw new Error("Needs implementation");
});

// equipment-and-access.feature

Given("I am signed in as an equipment reviewer in {string}", async ({}, arg1: string) => {
  // Step: Given I am signed in as an equipment reviewer in "Harbor Works"
  // From: e2e/features/pages/equipment-and-access.feature:7:5
  throw new Error("Needs implementation");
});

Given("{string} and {string} have each requested two laptops for my review", async ({}, arg1: string, arg2: string) => {
  // Step: And "Field Operations" and "Support" have each requested two laptops for my review
  // From: e2e/features/pages/equipment-and-access.feature:8:5
  throw new Error("Needs implementation");
});

Given("the field laptops are for {string} at {string}", async ({}, arg1: string, arg2: string) => {
  // Step: And the field laptops are for "Site surveys" at "North depot"
  // From: e2e/features/pages/equipment-and-access.feature:9:5
  throw new Error("Needs implementation");
});

When("I open the equipment approval queue on my dashboard", async ({}) => {
  // Step: When I open the equipment approval queue on my dashboard
  // From: e2e/features/pages/equipment-and-access.feature:10:5
  throw new Error("Needs implementation");
});

Then("I can identify the two laptop requests by team before opening either one", async ({}) => {
  // Step: Then I can identify the two laptop requests by team before opening either one
  // From: e2e/features/pages/equipment-and-access.feature:11:5
  throw new Error("Needs implementation");
});

When("I open the laptop request for the {string} team", async ({}, arg1: string) => {
  // Step: When I open the laptop request for the "Field Operations" team
  // From: e2e/features/pages/equipment-and-access.feature:12:5
  throw new Error("Needs implementation");
});

Then("I see two laptops for {string} at {string} for {string}", async ({}, arg1: string, arg2: string, arg3: string) => {
  // Step: Then I see two laptops for "Field Operations" at "North depot" for "Site surveys"
  // From: e2e/features/pages/equipment-and-access.feature:13:5
  throw new Error("Needs implementation");
});

Then("the equipment decision is still pending", async ({}) => {
  // Step: And the equipment decision is still pending
  // From: e2e/features/pages/equipment-and-access.feature:14:5
  throw new Error("Needs implementation");
});

Given("an equipment request assigned to me is listed in my approval queue", async ({}) => {
  // Step: And an equipment request assigned to me is listed in my approval queue
  // From: e2e/features/pages/equipment-and-access.feature:19:5
  throw new Error("Needs implementation");
});

Given("that request becomes unavailable before I open its details", async ({}) => {
  // Step: And that request becomes unavailable before I open its details
  // From: e2e/features/pages/equipment-and-access.feature:20:5
  throw new Error("Needs implementation");
});

When("I open the assigned request", async ({}) => {
  // Step: When I open the assigned request
  // From: e2e/features/pages/equipment-and-access.feature:21:5
  throw new Error("Needs implementation");
});

Then("I am told that the equipment request is unavailable", async ({}) => {
  // Step: Then I am told that the equipment request is unavailable
  // From: e2e/features/pages/equipment-and-access.feature:22:5
  throw new Error("Needs implementation");
});

Then("I see no restricted request details", async ({}) => {
  // Step: And I see no restricted request details
  // From: e2e/features/pages/equipment-and-access.feature:23:5
  throw new Error("Needs implementation");
});

When("I return to the equipment queue from the message", async ({}) => {
  // Step: When I return to the equipment queue from the message
  // From: e2e/features/pages/equipment-and-access.feature:24:5
  throw new Error("Needs implementation");
});

Then("the unavailable request is absent from the queue", async ({}) => {
  // Step: Then the unavailable request is absent from the queue
  // From: e2e/features/pages/equipment-and-access.feature:25:5
  throw new Error("Needs implementation");
});

Given("I am the initial administrator of {string}", async ({ page, authScenario, dashboardAcceptanceScenario }, arg1: string) => {
  await dashboardAcceptanceScenario.signInAsInitialAdministrator(page, authScenario, arg1);
});

Given("two linked workforce accounts named {string} belong to different teams", async ({}, arg1: string) => {
  // Step: And two linked workforce accounts named "Alex Lee" belong to different teams
  // From: e2e/features/pages/equipment-and-access.feature:30:5
  throw new Error("Needs implementation");
});

Given("I know the intended reviewer works in {string} but do not know their account ID", async ({}, arg1: string) => {
  // Step: And I know the intended reviewer works in "Field Operations" but do not know their account ID
  // From: e2e/features/pages/equipment-and-access.feature:31:5
  throw new Error("Needs implementation");
});

When("I look up {string} in workspace role settings", async ({}, arg1: string) => {
  // Step: When I look up "Alex Lee" in workspace role settings
  // From: e2e/features/pages/equipment-and-access.feature:32:5
  throw new Error("Needs implementation");
});

Then("I can distinguish the linked accounts by team without seeing accounts from another workspace", async ({}) => {
  // Step: Then I can distinguish the linked accounts by team without seeing accounts from another workspace
  // From: e2e/features/pages/equipment-and-access.feature:33:5
  throw new Error("Needs implementation");
});

When("I grant the equipment reviewer role to {string} in {string}", async ({}, arg1: string, arg2: string) => {
  // Step: When I grant the equipment reviewer role to "Alex Lee" in "Field Operations"
  // From: e2e/features/pages/equipment-and-access.feature:34:5
  throw new Error("Needs implementation");
});

Then("I see the active grant for that account alone after reopening workspace roles", async ({}) => {
  // Step: Then I see the active grant for that account alone after reopening workspace roles
  // From: e2e/features/pages/equipment-and-access.feature:35:5
  throw new Error("Needs implementation");
});

Given("the member {string} has the equipment reviewer role in {string}", async ({ dashboardAcceptanceScenario }, arg1: string, arg2: string) => {
  expect(arg2).toBe("Harbor Works");
  await dashboardAcceptanceScenario.seedLinkedRoleMember(arg1);
  await dashboardAcceptanceScenario.grantRoleToMember(arg1, "equipment-reviewer");
});

Given("another linked member holds the same equipment reviewer role", async ({ dashboardAcceptanceScenario }) => {
  const other = "other-reviewer@example.test";
  await dashboardAcceptanceScenario.seedLinkedRoleMember(other);
  await dashboardAcceptanceScenario.grantRoleToMember(other, "equipment-reviewer");
});

Given("{string} also holds the employee role", async ({ dashboardAcceptanceScenario }, arg1: string) => {
  await dashboardAcceptanceScenario.grantRoleToMember(arg1, "employee");
});

When("I revoke the equipment reviewer role from {string}", async ({ page, dashboardAcceptanceScenario }, arg1: string) => {
  await page.goto(new URL("/settings/workspace-roles", dashboardAcceptanceScenario.url).toString());
  const submitted = page.waitForURL((url) => url.searchParams.get("status") === "revoked");
  await page.getByRole("button", { name: `Revoke Equipment reviewer from ${arg1}`, exact: true }).click();
  await submitted;
  await page.reload();
});

Then("I receive confirmation that the equipment reviewer role was revoked", async ({ page }) => {
  await expect(page.getByRole("status")).toHaveText("Role revoked.");
});

Then("that member no longer has the equipment reviewer role in {string}", async ({ page, dashboardAcceptanceScenario }, arg1: string) => {
  expect(arg1).toBe("Harbor Works");
  expect(await dashboardAcceptanceScenario.memberHasRole("reviewer@example.test", "equipment-reviewer")).toBe(false);
  await expect(page.getByRole("button", { name: "Revoke Equipment reviewer from reviewer@example.test", exact: true })).toHaveCount(0);
});

Then("the other member retains the equipment reviewer role", async ({ dashboardAcceptanceScenario }) => {
  expect(await dashboardAcceptanceScenario.memberHasRole("other-reviewer@example.test", "equipment-reviewer")).toBe(true);
});

Then("the employee role for {string} remains active", async ({ dashboardAcceptanceScenario }, arg1: string) => {
  expect(await dashboardAcceptanceScenario.memberHasRole(arg1, "employee")).toBe(true);
});
