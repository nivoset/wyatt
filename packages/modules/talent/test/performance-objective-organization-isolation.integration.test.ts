import { strict as assert } from 'node:assert';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { Pool } from 'pg';
import { migrateModule } from '@wyatt/db/migrate';
import { createDatabase, withOrganization, type Database } from '@wyatt/db';
import { organizationMigrations } from '@wyatt/organization/migrations';
import type { ExecutionContext } from '@wyatt/kernel';
import { talentMigrations } from '../src/migrations.js';
import { createTalentModule } from '../src/index.js';
import { appUrl, ownerUrl, withPoolOrganization } from './learning-completion.integration-helpers.js';

test("a worker's performance objective is visible only within the worker's organization", async () => {
  await migrateModule(ownerUrl, 'organization', organizationMigrations);
  await migrateModule(ownerUrl, 'talent', talentMigrations);
  const owner = new Pool({ connectionString: ownerUrl });
  const app = new Pool({ connectionString: appUrl });
  const organizationIds: string[] = [];
  let applicationDatabase: Database | undefined;

  try {
    const role = await app.query<{ current_user: string; rolsuper: boolean; rolbypassrls: boolean }>(`SELECT current_user,
      (SELECT rolsuper FROM pg_roles WHERE rolname=current_user) AS rolsuper,
      (SELECT rolbypassrls FROM pg_roles WHERE rolname=current_user) AS rolbypassrls`);
    assert.deepEqual(role.rows[0], { current_user: 'wyatt_app', rolsuper: false, rolbypassrls: false });

    const catalog = await owner.query<{
      relrowsecurity: boolean;
      relforcerowsecurity: boolean;
      owner: string;
      has_policy: boolean;
    }>(`SELECT c.relrowsecurity, c.relforcerowsecurity, r.rolname AS owner,
      EXISTS (SELECT 1 FROM pg_policies p WHERE p.schemaname=n.nspname AND p.tablename=c.relname) AS has_policy
      FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace JOIN pg_roles r ON r.oid=c.relowner
      WHERE n.nspname='talent' AND c.relname='performance_objectives' AND c.relkind='r'`);
    assert.equal(catalog.rowCount, 1, 'performance objective storage must be provisioned');
    assert.equal(catalog.rows[0]?.relrowsecurity, true);
    assert.equal(catalog.rows[0]?.relforcerowsecurity, true);
    assert.equal(catalog.rows[0]?.has_policy, true);
    assert.notEqual(catalog.rows[0]?.owner, 'wyatt_app');

    applicationDatabase = createDatabase(appUrl);
    const talent = createTalentModule();
    const organizationA = randomUUID();
    const organizationB = randomUUID();
    organizationIds.push(organizationA, organizationB);
    await withPoolOrganization(app, organizationA, (client) => client.query(`INSERT INTO organization.workspaces
      (organization_id, name, primary_operating_jurisdiction, created_by_principal_id)
      VALUES ($1, $2, 'United States', $3)`, [organizationA, 'Objective Workspace A', randomUUID()]));
    await withPoolOrganization(app, organizationB, (client) => client.query(`INSERT INTO organization.workspaces
      (organization_id, name, primary_operating_jurisdiction, created_by_principal_id)
      VALUES ($1, $2, 'United States', $3)`, [organizationB, 'Objective Workspace B', randomUUID()]));

    const workerId = randomUUID() as ExecutionContext['principal']['id'];
    const context: ExecutionContext = {
      organizationId: organizationA as ExecutionContext['organizationId'],
      principal: {
        id: workerId,
        kind: 'user',
        permissions: ['talent.objective.record.own'],
      },
      now: new Date('2026-02-06T00:00:00.000Z'),
    };
    const result = await withOrganization(applicationDatabase, context, (transaction) =>
      talent.operations.recordOwnPerformanceObjective(context, {
        objective: 'Improve role-specific handoff quality',
        successMeasure: 'Record 10 complete handoffs by the review date',
        reviewDate: '2026-09-30',
      }, { transaction }));
    if (!result.ok) assert.fail(`The worker must see the objective they agreed: ${result.error.code}`);
    assert.deepEqual({
      objective: result.value.objective,
      successMeasure: result.value.successMeasure,
      reviewDate: result.value.reviewDate,
      workerPrincipalId: result.value.workerPrincipalId,
    }, {
      objective: 'Improve role-specific handoff quality',
      successMeasure: 'Record 10 complete handoffs by the review date',
      reviewDate: '2026-09-30',
      workerPrincipalId: workerId,
    });

    const withoutOrganization = await app.query('SELECT organization_id FROM talent.performance_objectives');
    assert.equal(withoutOrganization.rowCount, 0, 'performance objectives must be hidden without an organization context');

    const visible = await withPoolOrganization(app, organizationA, (client) => client.query<{
      organization_id: string;
      worker_principal_id: string;
      objective: string;
      success_measure: string;
      review_date: string;
    }>("SELECT organization_id, worker_principal_id, objective, success_measure, to_char(review_date, 'YYYY-MM-DD') AS review_date FROM talent.performance_objectives"));
    assert.deepEqual(visible.rows, [{
      organization_id: organizationA,
      worker_principal_id: workerId,
      objective: 'Improve role-specific handoff quality',
      success_measure: 'Record 10 complete handoffs by the review date',
      review_date: '2026-09-30',
    }]);

    const hiddenFromOtherOrganization = await withPoolOrganization(app, organizationB, (client) => client.query('SELECT organization_id FROM talent.performance_objectives'));
    assert.equal(hiddenFromOtherOrganization.rowCount, 0, 'another organization must not see the worker performance objective');
  } finally {
    if (organizationIds.length > 0) {
      await owner.query('DELETE FROM organization.workspaces WHERE organization_id = ANY($1::uuid[])', [organizationIds]);
    }
    await Promise.all([owner.end(), app.end(), applicationDatabase?.close()]);
  }
});
