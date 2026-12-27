import { expect } from '@playwright/test';
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { Given, When, Then } from '../../support/fixtures';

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
