import { expect } from '@playwright/test';
import { Then } from '../../support/fixtures';

Then("I do not see prospect marketing", async ({ page }) => {
  await expect(page.getByRole("heading", { name: "A clearer home for people operations.", exact: true })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "The real cost is the whole picture.", exact: true })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Plan details are being finalized.", exact: true })).toHaveCount(0);
});
