import { randomUUID } from 'node:crypto';
import { expect } from '@playwright/test';
import type { ExecutionContext, Principal } from '@wyatt/kernel';
import type { DashboardAcceptanceScenario } from '../../support/dashboard-acceptance';
import { migrateModule } from '@wyatt/db/migrate';
import { procurementMigrations } from '@wyatt/procurement/migrations';
import { Given, When, Then } from '../../support/fixtures';

type EquipmentRequestState = {
  requestId: string;
};

const states = new WeakMap<object, EquipmentRequestState>();

async function seedAssignedRequest(
  dashboardAcceptanceScenario: DashboardAcceptanceScenario,
  input: { item: string; quantity: number; workSite: string; requestingTeam: string; purpose: string },
  approverPrincipalId: Principal['id'],
): Promise<string> {
  const { wyatt, owner } = dashboardAcceptanceScenario;
  if (!wyatt || !owner) throw new Error('The signed-in equipment reviewer workspace is not provisioned');
  const requester: Principal = {
    id: `equipment-requester-${randomUUID()}` as Principal['id'],
    kind: 'user',
    verifiedContactEmail: `equipment-requester-${randomUUID()}@wyatt.test`,
    permissions: ['procurement.request.create', 'procurement.request.assign'],
  };
  const context: ExecutionContext = { ...owner, principal: requester };
  const created = await wyatt.modules.procurement.submitBusinessNeedRequest(context, {
    ...input,
    requestedDeliveryDate: '2027-04-30',
  });
  if (!created.ok) throw new Error(`Could not create synthetic ${input.requestingTeam} equipment request (${created.error.code})`);
  const assigned = await wyatt.modules.procurement.assignBusinessNeedRequest(context, {
    requestId: created.value.id,
    approverPrincipalId,
  });
  if (!assigned.ok) throw new Error(`Could not assign synthetic ${input.requestingTeam} equipment request (${assigned.error.code})`);
  return created.value.id;
}

function requireState(fixture: object): EquipmentRequestState {
  const state = states.get(fixture);
  if (!state) throw new Error('Given steps must assign an equipment request before opening its dashboard details');
  return state;
}

function withPermissions(context: ExecutionContext, ...permissions: string[]): ExecutionContext {
  return {
    ...context,
    principal: {
      ...context.principal,
      permissions: [...new Set([...context.principal.permissions, ...permissions])],
    },
  };
}

Given('I am signed in as a scoped equipment reviewer in {string}', async ({
  authScenario, dashboardAcceptanceScenario, page,
}, workspaceName: string) => {
  const url = await dashboardAcceptanceScenario.signIn(page, authScenario, 'equipment-reviewer');
  await expect(page.getByRole('heading', { name: 'My dashboard', exact: true })).toBeVisible();
  expect(page.url()).toBe(url);
  expect(new URL(url).pathname).toBe('/dashboard');
  expect(workspaceName).toBe('Harbor Works');
});

Given('an equipment request for two laptops is assigned to me for approval', async ({ dashboardAcceptanceScenario }) => {
  const { wyatt, owner, actor } = dashboardAcceptanceScenario;
  if (!wyatt || !owner || !actor) throw new Error('The signed-in equipment reviewer workspace is not provisioned');
  const migrationsUrl = process.env.DATABASE_OWNER_URL;
  if (!migrationsUrl) throw new Error('DATABASE_OWNER_URL is required for equipment dashboard acceptance');
  await migrateModule(migrationsUrl, 'procurement', procurementMigrations);

  const created = await wyatt.modules.procurement.submitBusinessNeedRequest(withPermissions(owner, 'procurement.request.create'), {
    item: 'laptops',
    quantity: 2,
    workSite: 'Harbor office',
    requestingTeam: 'Design',
    requestedDeliveryDate: '2027-04-30',
    purpose: 'Replace shared design workstations',
  });
  if (!created.ok) throw new Error(`Expected the equipment request to be submitted (${created.error.code})`);
  const assigned = await wyatt.modules.procurement.assignBusinessNeedRequest(withPermissions(owner, 'procurement.request.assign'), {
    requestId: created.value.id,
    approverPrincipalId: actor.principal.id,
  });
  if (!assigned.ok) throw new Error(`Expected the laptop request to be assigned (${assigned.error.code})`);
  states.set(dashboardAcceptanceScenario, { requestId: created.value.id });
});

Given('a separate equipment request is awaiting approval in another workspace', async ({ dashboardAcceptanceScenario }) => {
  const { wyatt, owner, actor } = dashboardAcceptanceScenario;
  if (!wyatt || !owner || !actor) throw new Error('The signed-in equipment reviewer workspace is not provisioned');
  const state = requireState(dashboardAcceptanceScenario);
  const otherWorkspaceContext = withPermissions(
    await dashboardAcceptanceScenario.createWorkspace(`Equipment Isolation ${randomUUID().slice(0, 8)}`),
    'procurement.request.create', 'procurement.request.assign',
  );
  const created = await wyatt.modules.procurement.submitBusinessNeedRequest(otherWorkspaceContext, {
    item: 'restricted projectors',
    quantity: 1,
    workSite: 'Other workspace office',
    requestingTeam: 'Confidential Projects',
    requestedDeliveryDate: '2027-04-30',
    purpose: 'Equip a restricted project room',
  });
  if (!created.ok) throw new Error(`Expected the other workspace request to be submitted (${created.error.code})`);
  const assigned = await wyatt.modules.procurement.assignBusinessNeedRequest(otherWorkspaceContext, {
    requestId: created.value.id,
    approverPrincipalId: actor.principal.id,
  });
  if (!assigned.ok) throw new Error(`Expected the other workspace request to be assigned (${assigned.error.code})`);
});

When('I open my equipment reviewer dashboard', async ({ dashboardAcceptanceScenario, page }) => {
  await dashboardAcceptanceScenario.open(page);
});

Then('my equipment approval queue shows the assigned laptop request as awaiting approval', async ({ page }) => {
  const queue = page.getByRole('region', { name: 'Equipment approval queue' });
  const request = queue.getByRole('listitem').filter({ hasText: '2 × laptops' });
  await expect(request).toContainText('Awaiting approval');
});

Then("the other workspace's request is absent from my equipment approval queue", async ({ page }) => {
  const queue = page.getByRole('region', { name: 'Equipment approval queue' });
  await expect(queue).not.toContainText('restricted projectors');
  await expect(queue).not.toContainText('Confidential Projects');
});

When('I open the assigned laptop request', async ({ dashboardAcceptanceScenario, page }) => {
  const state = requireState(dashboardAcceptanceScenario);
  await page.getByRole('region', { name: 'Equipment approval queue' }).getByRole('link', { name: '2 × laptops' }).click();
  await expect(page).toHaveURL(new RegExp(`[?&]equipment=${state.requestId}(?:&|#|$)`));
});

Then('I see the laptop request equipment, requesting team, and pending decision', async ({ page }) => {
  const details = page.getByRole('region', { name: 'Equipment request details' });
  await expect(details).toContainText('2 × laptops');
  await expect(details).toContainText('Requesting team: Design');
  await expect(details).toContainText('Decision pending');
});

Given('I am signed in as an equipment reviewer in {string}', async ({ page, authScenario, dashboardAcceptanceScenario }, workspaceName: string) => {
  expect(workspaceName).toBe('Harbor Works');
  await dashboardAcceptanceScenario.signIn(page, authScenario, 'equipment-reviewer');
  await dashboardAcceptanceScenario.setPersonalLayout(['equipment-review-queue']);
});

Given('{string} and {string} have each requested two laptops for my review', async ({ dashboardAcceptanceScenario }, fieldTeam: string, supportTeam: string) => {
  const actor = dashboardAcceptanceScenario.actor;
  if (!actor) throw new Error('The signed-in equipment reviewer account is not provisioned');
  await seedAssignedRequest(dashboardAcceptanceScenario, {
    item: 'laptops', quantity: 2, workSite: 'Support office', requestingTeam: supportTeam, purpose: 'Support work',
  }, actor.principal.id);
  expect(fieldTeam).not.toBe(supportTeam);
});

Given('the field laptops are for {string} at {string}', async ({ dashboardAcceptanceScenario }, purpose: string, workSite: string) => {
  const actor = dashboardAcceptanceScenario.actor;
  if (!actor) throw new Error('The signed-in equipment reviewer account is not provisioned');
  await seedAssignedRequest(dashboardAcceptanceScenario, {
    item: 'laptops', quantity: 2, workSite, requestingTeam: 'Field Operations', purpose,
  }, actor.principal.id);
});

When('I open the equipment approval queue on my dashboard', async ({ dashboardAcceptanceScenario, page }) => {
  await page.reload();
});

Then('I can identify the two laptop requests by team before opening either one', async ({ page }) => {
  const queue = page.getByRole('region', { name: 'Equipment approval queue' });
  const requests = queue.getByRole('listitem');
  await expect(requests).toHaveCount(2);
  await expect(requests.filter({ hasText: 'Field Operations' })).toHaveCount(1);
  await expect(requests.filter({ hasText: 'Support' })).toHaveCount(1);
});

When('I open the laptop request for the {string} team', async ({ page }, team: string) => {
  const request = page.getByRole('region', { name: 'Equipment approval queue' }).getByRole('listitem').filter({ hasText: team });
  await request.getByRole('link').click();
});

Then('I see two laptops for {string} at {string} for {string}', async ({ page }, team: string, workSite: string, purpose: string) => {
  const details = page.locator('#equipment-details');
  await expect(details).toContainText('2 × laptops');
  await expect(details).toContainText(`Requesting team: ${team}`);
  await expect(details).toContainText(`Work site: ${workSite}`);
  await expect(details).toContainText(purpose);
});

Then('the equipment decision is still pending', async ({ page }) => {
  await expect(page.locator('#equipment-details')).toContainText('Decision pending');
});

Given('an equipment request assigned to me is listed in my approval queue', async ({ dashboardAcceptanceScenario }) => {
  const { actor } = dashboardAcceptanceScenario;
  if (!actor) throw new Error('The signed-in equipment reviewer account is not provisioned');
  const requestId = await seedAssignedRequest(dashboardAcceptanceScenario, {
    item: 'restricted laptops', quantity: 2, workSite: 'Harbor office', requestingTeam: 'Finance',
    purpose: 'Equip the finance team',
  }, actor.principal.id);
  states.set(dashboardAcceptanceScenario, { requestId });
});

Given('that request becomes unavailable before I open its details', async ({ dashboardAcceptanceScenario }) => {
  const { wyatt, owner } = dashboardAcceptanceScenario;
  if (!wyatt || !owner) throw new Error('The signed-in equipment reviewer workspace is not provisioned');
  const state = requireState(dashboardAcceptanceScenario);
  const reassigned = await wyatt.modules.procurement.assignBusinessNeedRequest(
    withPermissions(owner, 'procurement.request.assign'),
    { requestId: state.requestId, approverPrincipalId: `replacement-reviewer-${randomUUID()}` as Principal['id'] },
  );
  if (!reassigned.ok) throw new Error(`Could not change the synthetic request assignment (${reassigned.error.code})`);
});

When('I open the assigned request', async ({ dashboardAcceptanceScenario, page }) => {
  const state = requireState(dashboardAcceptanceScenario);
  const url = new URL('/dashboard', page.url());
  url.searchParams.set('equipment', state.requestId);
  url.hash = 'equipment-details';
  await page.goto(url.toString());
});

Then('I am told that the equipment request is unavailable', async ({ page }) => {
  await expect(page.locator('#equipment-details').getByRole('alert')).toHaveText('This equipment request is unavailable.');
});

Then('I see no restricted request details', async ({ page }) => {
  const details = page.locator('#equipment-details');
  await expect(details).not.toContainText('restricted laptops');
  await expect(details).not.toContainText('Finance');
  await expect(details).not.toContainText('Harbor office');
  await expect(details).not.toContainText('Equip the finance team');
});

When('I return to the equipment queue from the message', async ({ page }) => {
  await page.getByRole('link', { name: 'Return to equipment queue' }).click();
});

Then('the unavailable request is absent from the queue', async ({ page }) => {
  const queue = page.getByRole('region', { name: 'Equipment approval queue' });
  await expect(queue.getByRole('listitem').filter({ hasText: 'restricted laptops' })).toHaveCount(0);
});
