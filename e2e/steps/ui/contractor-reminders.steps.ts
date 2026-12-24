import { expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { Given, When, Then } from '../../support/fixtures';

async function setUpReminderReview({ page, authScenario, dashboardAcceptanceScenario, contractorReminderAcceptanceScenario }: {
  page: import('@playwright/test').Page;
  authScenario: import('../../support/auth-scenario').AuthScenario;
  dashboardAcceptanceScenario: import('../../support/dashboard-acceptance').DashboardAcceptanceScenario;
  contractorReminderAcceptanceScenario: import('../../support/contractor-reminder-acceptance').ContractorReminderAcceptanceScenario;
}) {
  await dashboardAcceptanceScenario.signIn(page, authScenario, 'workspace-admin');
  await contractorReminderAcceptanceScenario.provision(dashboardAcceptanceScenario);
  await dashboardAcceptanceScenario.open(page);
}

Given('Riley has unfinished onboarding tasks assigned to Riley', async ({
  page, authScenario, dashboardAcceptanceScenario, contractorReminderAcceptanceScenario,
}) => {
  await setUpReminderReview({ page, authScenario, dashboardAcceptanceScenario, contractorReminderAcceptanceScenario });
});

Given('an administrator is authorized to send Riley an onboarding reminder', async ({ dashboardAcceptanceScenario, contractorReminderAcceptanceScenario }) => {
  const actor = dashboardAcceptanceScenario.actor;
  const wyatt = dashboardAcceptanceScenario.wyatt;
  expect(actor?.principal.permissions).toContain('onboarding.contractor.reminder.send');
  expect(wyatt).toBeDefined();
  if (!actor || !wyatt) throw new Error('Authorized administrator fixture is missing');
  const target = { contractorPrincipalId: contractorReminderAcceptanceScenario.rileyPrincipal };
  const preview = await wyatt.modules.onboarding.prepareContractorReminder(actor, target);
  expect(preview.ok).toBe(true);
  if (preview.ok) expect(preview.value.outstandingTaskNames).toEqual(contractorReminderAcceptanceScenario.rileyTasks);

  const denied = await wyatt.modules.onboarding.prepareContractorReminder({
    ...actor,
    principal: { ...actor.principal, permissions: [] },
  }, target);
  expect(denied).toEqual({ ok: false, error: { code: 'forbidden' } });

  if (!preview.ok) throw new Error('Reminder preview is required to verify tenant isolation');
  const deniedConfirm = await wyatt.modules.onboarding.confirmContractorReminder({
    ...actor,
    principal: { ...actor.principal, permissions: [] },
  }, { ...target, confirmationId: preview.value.confirmationId });
  expect(deniedConfirm).toEqual({ ok: false, error: { code: 'forbidden' } });
  const foreignTenant = await wyatt.modules.onboarding.confirmContractorReminder({
    ...actor,
    organizationId: randomUUID() as typeof actor.organizationId,
  }, { ...target, confirmationId: preview.value.confirmationId });
  expect(foreignTenant).toEqual({ ok: false, error: { code: 'not_found' } });
});

When('the administrator prepares Riley\'s reminder from Riley\'s onboarding checklist', async ({
  page,
  contractorReminderAcceptanceScenario,
}) => {
  const candidate = page.getByRole('listitem').filter({ hasText: contractorReminderAcceptanceScenario.rileyName });
  await candidate.getByRole('link', { name: 'Review reminder' }).click();
});

Then('Wyatt shows Riley\'s name and the intended recipient email address', async ({ page, contractorReminderAcceptanceScenario }) => {
  const preview = page.getByRole('region', { name: 'Reminder preview' });
  await expect(preview).toContainText(contractorReminderAcceptanceScenario.rileyName);
  await expect(preview).toContainText(contractorReminderAcceptanceScenario.rileyEmail);
});

Then('Wyatt shows the prefilled reminder message for review', async ({ page }) => {
  await expect(page.getByRole('textbox', { name: 'Reminder message' })).toHaveValue(
    'You have outstanding onboarding tasks in Wyatt. Sign in to review your checklist and complete the remaining items.',
  );
});

Then('the preview identifies only Riley\'s unfinished assigned tasks inside Wyatt', async ({ page, contractorReminderAcceptanceScenario }) => {
  const taskList = page.getByRole('list', { name: 'Outstanding assigned tasks' });
  for (const taskName of contractorReminderAcceptanceScenario.rileyTasks) await expect(taskList).toContainText(taskName);
  await expect(taskList).not.toContainText(contractorReminderAcceptanceScenario.peerTask);
});

Then('the reminder message contains no task names or case details', async ({ page, contractorReminderAcceptanceScenario }) => {
  const message = page.getByRole('textbox', { name: 'Reminder message' });
  for (const taskName of contractorReminderAcceptanceScenario.rileyTasks) await expect(message).not.toContainText(taskName);
  await expect(message).not.toContainText(contractorReminderAcceptanceScenario.peerTask);
});

Then('the reminder message is read-only', async ({ page }) => {
  await expect(page.getByRole('textbox', { name: 'Reminder message' })).toHaveJSProperty('readOnly', true);
});

Then('Wyatt offers Send and Cancel', async ({ page }) => {
  await expect(page.getByRole('button', { name: 'Send' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Cancel' })).toBeVisible();
});

Then('Wyatt has not queued a reminder email', async ({ contractorReminderAcceptanceScenario }) => {
  expect(await contractorReminderAcceptanceScenario.reminderWasNotQueued()).toBe(true);
});

Given('an authorized administrator is reviewing Riley\'s prepared onboarding reminder', async ({
  page, authScenario, dashboardAcceptanceScenario, contractorReminderAcceptanceScenario,
}) => {
  await setUpReminderReview({ page, authScenario, dashboardAcceptanceScenario, contractorReminderAcceptanceScenario });
  const candidate = page.getByRole('listitem').filter({ hasText: contractorReminderAcceptanceScenario.rileyName });
  await candidate.getByRole('link', { name: 'Review reminder' }).click();
  await expect(page.getByRole('region', { name: 'Reminder preview' })).toBeVisible();
});

When('the administrator cancels the reminder', async ({ page }) => {
  await page.getByRole('link', { name: 'Cancel' }).click();
});

When('the administrator confirms Riley\'s reminder', async ({ page, contractorReminderAcceptanceScenario }) => {
  contractorReminderAcceptanceScenario.confirmationId = await page.locator('input[name="confirmationId"]').inputValue();
  await page.getByRole('button', { name: 'Send' }).click();
});

When('Riley\'s assigned tasks become unavailable before confirmation', async ({ contractorReminderAcceptanceScenario }) => {
  await contractorReminderAcceptanceScenario.removeRileyAssignments();
});

Then('Wyatt does not queue a reminder email', async ({ contractorReminderAcceptanceScenario }) => {
  expect(await contractorReminderAcceptanceScenario.reminderWasNotQueued()).toBe(true);
});

Then('Riley\'s onboarding progress remains unchanged', async ({ contractorReminderAcceptanceScenario }) => {
  expect(await contractorReminderAcceptanceScenario.progressIsUnchanged()).toBe(true);
});

Then('Wyatt queues one generic reminder for Riley', async ({ page, dashboardAcceptanceScenario, contractorReminderAcceptanceScenario }) => {
  await expect(page).toHaveURL(/reminder=queued/);
  expect(await contractorReminderAcceptanceScenario.queuedReminderIsUnique()).toBe(true);
  const retry = await contractorReminderAcceptanceScenario.confirmAgain(dashboardAcceptanceScenario);
  expect(retry).toEqual({ ok: true, value: { queued: true, duplicate: true } });
  expect(await contractorReminderAcceptanceScenario.queuedReminderIsUnique()).toBe(true);
  expect(await contractorReminderAcceptanceScenario.queuedReminderPayload()).toEqual({
    destinationEmail: contractorReminderAcceptanceScenario.rileyEmail,
    message: 'You have outstanding onboarding tasks in Wyatt. Sign in to review your checklist and complete the remaining items.',
  });
});

Then('the queued reminder contains no task names or case details', async ({ contractorReminderAcceptanceScenario }) => {
  const payload = await contractorReminderAcceptanceScenario.queuedReminderPayload();
  expect(payload).toBeDefined();
  const serialized = JSON.stringify(payload);
  for (const taskName of contractorReminderAcceptanceScenario.rileyTasks) expect(serialized).not.toContain(taskName);
  expect(serialized).not.toContain(contractorReminderAcceptanceScenario.peerTask);
});

Then('the reminder confirmation is unavailable', async ({ page }) => {
  await expect(page).toHaveURL(/reminder=unavailable/);
});
