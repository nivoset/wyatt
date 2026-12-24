import { strict as assert } from 'node:assert';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { createDatabase, withOrganization } from '@wyatt/db';
import { migrateModule } from '@wyatt/db/migrate';
import type { ExecutionContext, OrganizationId, PrincipalId } from '@wyatt/kernel';
import { organizationMigrations } from '@wyatt/organization/migrations';
import { createAccessModule } from '../src/index.js';
import { accessMigrations } from '../src/migrations.js';

const ownerUrl = process.env.DATABASE_OWNER_URL;
const appUrl = process.env.DATABASE_APP_URL;
if (!ownerUrl || !appUrl) throw new Error('DATABASE_OWNER_URL and DATABASE_APP_URL are required for access integration tests');

test('dashboard layouts persist per workspace and user and filter shared defaults by current role permissions', async () => {
  await migrateModule(ownerUrl, 'organization', organizationMigrations);
  await migrateModule(ownerUrl, 'access', accessMigrations);
  const owner = createDatabase(ownerUrl);
  const app = createDatabase(appUrl);
  const organizationA = randomUUID() as OrganizationId;
  const organizationB = randomUUID() as OrganizationId;
  const adminId = randomUUID() as PrincipalId;
  const aliceId = randomUUID() as PrincipalId;
  const bobId = randomUUID() as PrincipalId;
  const linked = new Set([aliceId, bobId]);
  const access = createAccessModule({
    workspaceRoles: {
      isInitialAdministrator: async (context) => context.organizationId === organizationA && context.principal.id === adminId,
      isLinkedEmployee: async (context, target) => context.organizationId === organizationA && linked.has(target),
    },
  }).operations;

  const account = (organizationId: OrganizationId, principalId: PrincipalId, permissions: readonly string[] = []): ExecutionContext => ({
    organizationId,
    principal: { id: principalId, kind: 'user', permissions, verifiedContactEmail: `${principalId}@example.test` },
    now: new Date('2026-12-22T00:00:00Z'),
  });
  const run = <K extends keyof Pick<typeof access, 'grantWorkspaceRole' | 'revokeWorkspaceRole' | 'getOwnWorkspacePermissions' | 'getMyDashboardLayout' | 'saveMyDashboardLayout' | 'setWorkspaceDashboardDefault'>>(
    name: K, context: ExecutionContext, input: unknown,
  ): ReturnType<(typeof access)[K]> => withOrganization(app, context, async (transaction) => access[name](context, input, { transaction })) as ReturnType<(typeof access)[K]>;

  try {
    for (const organizationId of [organizationA, organizationB]) {
      await withOrganization(owner, { organizationId }, async (_transaction, client) => {
        await client.query(
          `INSERT INTO organization.workspaces (organization_id, name, primary_operating_jurisdiction, created_by_principal_id)
           VALUES ($1, 'Dashboard test workspace', 'United Kingdom', $2)`,
          [organizationId, adminId],
        );
      });
    }
    await withOrganization(owner, { organizationId: organizationA }, async (_transaction, client) => {
      await client.query(
        `INSERT INTO access.workspace_dashboard_defaults (organization_id, widget_ids, updated_at, updated_by_principal_id)
         VALUES ($1, $2::jsonb, now(), $3)`,
        [organizationA, JSON.stringify(['my-time-off', 'equipment-review-queue']), adminId],
      );
    });
    await withOrganization(owner, { organizationId: organizationB }, async (_transaction, client) => {
      await client.query(
        `INSERT INTO access.workspace_dashboard_defaults (organization_id, widget_ids, updated_at, updated_by_principal_id)
         VALUES ($1, $2::jsonb, now(), $3)`,
        [organizationB, JSON.stringify(['my-work-profile']), adminId],
      );
    });

    const admin = account(organizationA, adminId);
    assert.deepEqual(await run('grantWorkspaceRole', admin, { targetPrincipalId: aliceId, roleId: 'employee' }), { ok: true, value: true });
    assert.deepEqual(await run('setWorkspaceDashboardDefault', account(organizationA, aliceId), { widgetIds: ['my-work-profile'] }), {
      ok: false, error: { code: 'forbidden' },
    });
    const permissions = await run('getOwnWorkspacePermissions', account(organizationA, aliceId), {});
    assert.equal(permissions.ok, true);
    if (!permissions.ok) throw new Error('Expected the linked employee role to resolve');
    const alice = account(organizationA, aliceId, permissions.value);

    assert.deepEqual(await run('getMyDashboardLayout', alice, {}), {
      ok: true, value: { widgetIds: ['my-time-off'], personalized: false, configured: true },
    });
    assert.deepEqual(await run('saveMyDashboardLayout', alice, { widgetIds: ['my-time-off'] }), { ok: true, value: true });
    assert.deepEqual(await run('getMyDashboardLayout', alice, {}), {
      ok: true, value: { widgetIds: ['my-time-off'], personalized: true, configured: true },
    });
    assert.deepEqual(await run('setWorkspaceDashboardDefault', admin, { widgetIds: ['my-work-profile'] }), { ok: true, value: true });
    assert.deepEqual(await run('getMyDashboardLayout', alice, {}), {
      ok: true, value: { widgetIds: ['my-time-off'], personalized: true, configured: true },
    });

    assert.deepEqual(await run('saveMyDashboardLayout', alice, { widgetIds: [] }), { ok: true, value: true });
    assert.deepEqual(await run('getMyDashboardLayout', alice, {}), {
      ok: true, value: { widgetIds: [], personalized: true, configured: true },
    });
    assert.deepEqual(await run('setWorkspaceDashboardDefault', admin, { widgetIds: ['my-work-profile'] }), { ok: true, value: true });
    assert.deepEqual(await run('getMyDashboardLayout', alice, {}), {
      ok: true, value: { widgetIds: [], personalized: true, configured: true },
    });
    assert.deepEqual(await run('setWorkspaceDashboardDefault', admin, { widgetIds: ['my-work-profile', 'my-time-off'] }), { ok: true, value: true });
    assert.deepEqual(await run('getMyDashboardLayout', alice, {}), {
      ok: true, value: { widgetIds: ['my-work-profile', 'my-time-off'], personalized: false, configured: true },
    });

    assert.deepEqual(await run('getMyDashboardLayout', account(organizationA, bobId), {}), {
      ok: true, value: { widgetIds: ['my-work-profile'], personalized: false, configured: true },
    });
    assert.deepEqual(await run('getMyDashboardLayout', account(organizationB, aliceId), {}), {
      ok: true, value: { widgetIds: ['my-work-profile'], personalized: false, configured: true },
    });
    assert.deepEqual(await run('saveMyDashboardLayout', account(organizationA, bobId), { widgetIds: ['my-work-profile'] }), { ok: true, value: true });
    assert.deepEqual(await run('saveMyDashboardLayout', account(organizationA, aliceId), { widgetIds: ['equipment-review-queue'] }), {
      ok: false, error: { code: 'forbidden' },
    });

    assert.deepEqual(await run('grantWorkspaceRole', admin, { targetPrincipalId: aliceId, roleId: 'equipment-reviewer' }), { ok: true, value: true });
    const equipmentPermissions = await run('getOwnWorkspacePermissions', account(organizationA, aliceId), {});
    assert.equal(equipmentPermissions.ok, true);
    if (!equipmentPermissions.ok) throw new Error('Expected the updated dashboard permissions');
    assert.deepEqual(await run('saveMyDashboardLayout', account(organizationA, aliceId, equipmentPermissions.value), { widgetIds: ['equipment-review-queue'] }), { ok: true, value: true });
    assert.deepEqual(await run('revokeWorkspaceRole', admin, { targetPrincipalId: aliceId, roleId: 'equipment-reviewer' }), { ok: true, value: true });
    const revokedPermissions = await run('getOwnWorkspacePermissions', account(organizationA, aliceId), {});
    assert.equal(revokedPermissions.ok, true);
    if (!revokedPermissions.ok) throw new Error('Expected the revoked permissions to resolve');
    assert.deepEqual(await run('getMyDashboardLayout', account(organizationA, aliceId, revokedPermissions.value), {}), {
      ok: true, value: { widgetIds: [], personalized: true, configured: true },
    });

    for (const principalId of [aliceId, bobId]) {
      await withOrganization(app, account(organizationA, principalId), async (_transaction, client) => {
        const visible = await client.query<{ principal_id: string }>(
          'SELECT principal_id FROM access.workspace_dashboard_personal_layouts WHERE organization_id = $1',
          [organizationA],
        );
        assert.deepEqual(visible.rows.map(({ principal_id }) => principal_id), [principalId]);
      });
    }
    await withOrganization(app, account(organizationA, bobId), async (_transaction, client) => {
      const changed = await client.query(
        `UPDATE access.workspace_dashboard_personal_layouts SET widget_ids = '["my-work-profile"]'::jsonb
         WHERE organization_id = $1 AND principal_id = $2`,
        [organizationA, aliceId],
      );
      assert.equal(changed.rowCount, 0);
    });
    assert.deepEqual(await run('saveMyDashboardLayout', account(organizationA, aliceId), { widgetIds: [] }), { ok: true, value: true });
    await withOrganization(app, account(organizationA, bobId), async (_transaction, client) => {
      const deleted = await client.query(
        'DELETE FROM access.workspace_dashboard_personal_layouts WHERE organization_id = $1 AND principal_id = $2',
        [organizationA, aliceId],
      );
      assert.equal(deleted.rowCount, 0);
    });
    assert.deepEqual(await run('setWorkspaceDashboardDefault', admin, { widgetIds: ['my-time-off'] }), { ok: true, value: true });
    assert.deepEqual(await run('getMyDashboardLayout', account(organizationA, aliceId, revokedPermissions.value), {}), {
      ok: true, value: { widgetIds: ['my-time-off'], personalized: false, configured: true },
    });

  } finally {
    for (const organizationId of [organizationA, organizationB]) {
      await withOrganization(owner, { organizationId }, async (_transaction, client) => {
        await client.query('DELETE FROM organization.workspaces WHERE organization_id = $1', [organizationId]);
      });
    }
    await Promise.all([owner.close(), app.close()]);
  }
});
