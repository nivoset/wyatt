import { expect } from '@playwright/test';
import { When, Then } from '../../support/fixtures';

When("I open the root page in my workspace", async ({ page, dashboardAcceptanceScenario }) => {
  await page.goto(dashboardAcceptanceScenario.url);
});

When("I open the products page in my workspace", async ({ page, dashboardAcceptanceScenario }) => {
  await page.goto(new URL("/products", dashboardAcceptanceScenario.url).toString());
});

When("I open the tracking page in my workspace", async ({ page, dashboardAcceptanceScenario }) => {
  await page.goto(new URL("/tracking", dashboardAcceptanceScenario.url).toString());
});

Then("I do not see prospect marketing", async ({ page }) => {
  await expect(page.getByRole("heading", { name: "A clearer home for people operations.", exact: true })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "The real cost is the whole picture.", exact: true })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Plan details are being finalized.", exact: true })).toHaveCount(0);
});
