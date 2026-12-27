import { strict as assert } from 'node:assert';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { Pool, type PoolClient } from 'pg';
import { migrateModule } from '@wyatt/db/migrate';
import { createDatabase, withOrganization, type Database } from '@wyatt/db';
import { organizationMigrations } from '@wyatt/organization/migrations';
import type { ExecutionContext } from '@wyatt/kernel';
import { talentMigrations } from '../src/migrations.js';
import { createTalentModule } from '../src/index.js';

function requiredDatabaseUrl(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required to run the learning completion organization-isolation integration test`);
  return value;
}

const ownerUrl = requiredDatabaseUrl('DATABASE_OWNER_URL');
const appUrl = requiredDatabaseUrl('DATABASE_APP_URL');

async function withPoolOrganization<T>(pool: Pool, organizationId: string, action: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query("SELECT set_config('app.organization_id', $1, true)", [organizationId]);
    const value = await action(client);
    await client.query('COMMIT');
    return value;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

test("an administrator's correction history is visible only within the challenged worker's organization", async () => {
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
      WHERE n.nspname='talent' AND c.relname='performance_record_corrections' AND c.relkind='r'`);
    assert.equal(catalog.rowCount, 1, 'correction history storage must be provisioned');
    assert.equal(catalog.rows[0]?.relrowsecurity, true);
    assert.equal(catalog.rows[0]?.relforcerowsecurity, true);
    assert.equal(catalog.rows[0]?.has_policy, true);
    assert.notEqual(catalog.rows[0]?.owner, 'wyatt_app');

    const privileges = await owner.query<{
      can_select: boolean;
      can_insert: boolean;
      can_update: boolean;
      can_delete: boolean;
    }>(`SELECT
      has_table_privilege('wyatt_app', 'talent.performance_record_corrections', 'SELECT') AS can_select,
      has_table_privilege('wyatt_app', 'talent.performance_record_corrections', 'INSERT') AS can_insert,
      has_table_privilege('wyatt_app', 'talent.performance_record_corrections', 'UPDATE') AS can_update,
      has_table_privilege('wyatt_app', 'talent.performance_record_corrections', 'DELETE') AS can_delete`);
    assert.deepEqual(privileges.rows[0], {
      can_select: true,
      can_insert: true,
      can_update: false,
      can_delete: false,
    }, 'the application may record and read corrections but cannot rewrite their history');

    applicationDatabase = createDatabase(appUrl);
    const talent = createTalentModule();
    const organizationA = randomUUID();
    const organizationB = randomUUID();
    organizationIds.push(organizationA, organizationB);
    await withPoolOrganization(app, organizationA, (client) => client.query(`INSERT INTO organization.workspaces
      (organization_id, name, primary_operating_jurisdiction, created_by_principal_id)
      VALUES ($1, $2, 'United States', $3)`, [organizationA, 'Correction Workspace A', randomUUID()]));
    await withPoolOrganization(app, organizationB, (client) => client.query(`INSERT INTO organization.workspaces
      (organization_id, name, primary_operating_jurisdiction, created_by_principal_id)
      VALUES ($1, $2, 'United States', $3)`, [organizationB, 'Correction Workspace B', randomUUID()]));

    const administratorId = randomUUID() as ExecutionContext['principal']['id'];
    const context: ExecutionContext = {
      organizationId: organizationA as ExecutionContext['organizationId'],
      principal: {
        id: administratorId,
        kind: 'user',
        permissions: ['talent.performance.record.correct'],
      },
      now: new Date('2026-02-06T00:00:00.000Z'),
    };
    const input = {
      recordReference: 'review-2026-annual-1/project-report-date',
      disputedStatement: 'The project report was submitted after the review date.',
      correctedStatement: 'The project report was submitted on the review date.',
    };
    const result = await withOrganization(applicationDatabase, context, (transaction) =>
      talent.operations.recordPerformanceRecordCorrection(context, input, { transaction }));
    if (!result.ok) assert.fail(`The corrected statement must be the current record: ${result.error.code}`);
    assert.equal(result.value.currentStatement, input.correctedStatement);
    assert.deepEqual(result.value.correctionHistory, [{
      previousStatement: input.disputedStatement,
      correctedStatement: input.correctedStatement,
      correctedByPrincipalId: administratorId,
      correctedAt: context.now,
    }]);

    const withoutOrganization = await app.query('SELECT organization_id FROM talent.performance_record_corrections');
    assert.equal(withoutOrganization.rowCount, 0, 'correction history must be hidden without an organization context');

    const visible = await withPoolOrganization(app, organizationA, (client) => client.query<{
      organization_id: string;
      record_reference: string;
      previous_statement: string;
      corrected_statement: string;
      corrected_by_principal_id: string;
      recorded_at: Date;
    }>(`SELECT organization_id, record_reference, previous_statement, corrected_statement,
      corrected_by_principal_id, recorded_at FROM talent.performance_record_corrections`));
    assert.equal(visible.rowCount, 1);
    assert.deepEqual({
      organization_id: visible.rows[0]?.organization_id,
      record_reference: visible.rows[0]?.record_reference,
      previous_statement: visible.rows[0]?.previous_statement,
      corrected_statement: visible.rows[0]?.corrected_statement,
      corrected_by_principal_id: visible.rows[0]?.corrected_by_principal_id,
      recorded_at: visible.rows[0]?.recorded_at.toISOString(),
    }, {
      organization_id: organizationA,
      record_reference: input.recordReference,
      previous_statement: input.disputedStatement,
      corrected_statement: input.correctedStatement,
      corrected_by_principal_id: administratorId,
      recorded_at: context.now.toISOString(),
    });

    const hiddenFromOtherOrganization = await withPoolOrganization(app, organizationB, (client) =>
      client.query('SELECT organization_id FROM talent.performance_record_corrections'));
    assert.equal(hiddenFromOtherOrganization.rowCount, 0, 'another organization must not see the worker correction history');
  } finally {
    if (organizationIds.length > 0) {
      await owner.query('DELETE FROM organization.workspaces WHERE organization_id = ANY($1::uuid[])', [organizationIds]);
    }
    await Promise.all([owner.end(), app.end(), applicationDatabase?.close()]);
  }
});
