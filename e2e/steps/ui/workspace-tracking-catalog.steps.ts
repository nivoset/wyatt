import { expect } from "@playwright/test";
import { Then } from "../../support/fixtures";

Then("I do not see the internal tracking catalog", async ({ page }) => {
  await expect(page).toHaveURL(/\/dashboard(?:\?|$)/);
  await expect(page.getByRole("heading", { name: "My dashboard", exact: true })).toBeVisible();
  await expect(page.getByText(/domain areas specified\. Pick one to start building\./)).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Back to public home", exact: true })).toHaveCount(0);
});
