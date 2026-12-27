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

test("a worker's review response is visible only within the worker's organization", async () => {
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
      WHERE n.nspname='talent' AND c.relname='performance_review_responses' AND c.relkind='r'`);
    assert.equal(catalog.rowCount, 1, 'review response storage must be provisioned');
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
      VALUES ($1, $2, 'United States', $3)`, [organizationA, 'Review Response Workspace A', randomUUID()]));
    await withPoolOrganization(app, organizationB, (client) => client.query(`INSERT INTO organization.workspaces
      (organization_id, name, primary_operating_jurisdiction, created_by_principal_id)
      VALUES ($1, $2, 'United States', $3)`, [organizationB, 'Review Response Workspace B', randomUUID()]));

    const workerId = randomUUID() as ExecutionContext['principal']['id'];
    const context: ExecutionContext = {
      organizationId: organizationA as ExecutionContext['organizationId'],
      principal: {
        id: workerId,
        kind: 'user',
        permissions: ['talent.review.response.record.own'],
      },
      now: new Date('2026-02-06T00:00:00.000Z'),
    };
    const input = {
      reviewReference: 'review-2026-annual-1',
      disputedStatement: 'The project report was submitted after the review date.',
      response: 'The project record shows the report was submitted on the review date.',
    };
    const result = await withOrganization(applicationDatabase, context, (transaction) =>
      talent.operations.recordOwnPerformanceReviewResponse(context, input, { transaction }));
    if (!result.ok) assert.fail(`The worker must see their response alongside the disputed statement: ${result.error.code}`);
    assert.deepEqual({
      reviewReference: result.value.reviewReference,
      disputedStatement: result.value.disputedStatement,
      response: result.value.response,
      workerPrincipalId: result.value.workerPrincipalId,
    }, {
      ...input,
      workerPrincipalId: workerId,
    });

    const withoutOrganization = await app.query('SELECT organization_id FROM talent.performance_review_responses');
    assert.equal(withoutOrganization.rowCount, 0, 'review responses must be hidden without an organization context');

    const visible = await withPoolOrganization(app, organizationA, (client) => client.query<{
      organization_id: string;
      worker_principal_id: string;
      review_reference: string;
      disputed_statement: string;
      response: string;
    }>(`SELECT organization_id, worker_principal_id, review_reference, disputed_statement, response
      FROM talent.performance_review_responses`));
    assert.deepEqual(visible.rows, [{
      organization_id: organizationA,
      worker_principal_id: workerId,
      review_reference: input.reviewReference,
      disputed_statement: input.disputedStatement,
      response: input.response,
    }]);

    const hiddenFromOtherOrganization = await withPoolOrganization(app, organizationB, (client) =>
      client.query('SELECT organization_id FROM talent.performance_review_responses'));
    assert.equal(hiddenFromOtherOrganization.rowCount, 0, 'another organization must not see the worker review response');
  } finally {
    if (organizationIds.length > 0) {
      await owner.query('DELETE FROM organization.workspaces WHERE organization_id = ANY($1::uuid[])', [organizationIds]);
    }
    await Promise.all([owner.end(), app.end(), applicationDatabase?.close()]);
  }
});

test("a worker's access-barrier report is visible only within the worker's organization", async () => {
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
      WHERE n.nspname='talent' AND c.relname='learning_access_barrier_reports' AND c.relkind='r'`);
    assert.equal(catalog.rowCount, 1, 'access-barrier report storage must be provisioned');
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
      VALUES ($1, $2, 'United States', $3)`, [organizationA, 'Barrier Report Workspace A', randomUUID()]));
    await withPoolOrganization(app, organizationB, (client) => client.query(`INSERT INTO organization.workspaces
      (organization_id, name, primary_operating_jurisdiction, created_by_principal_id)
      VALUES ($1, $2, 'United States', $3)`, [organizationB, 'Barrier Report Workspace B', randomUUID()]));

    const workerId = randomUUID() as ExecutionContext['principal']['id'];
    const context: ExecutionContext = {
      organizationId: organizationA as ExecutionContext['organizationId'],
      principal: {
        id: workerId,
        kind: 'user',
        permissions: ['talent.learning.access_barrier.report.own'],
      },
      now: new Date('2026-02-06T00:00:00.000Z'),
    };
    const input = {
      assignmentReference: 'required-learning-2026-01',
      accessBarrier: 'The required training video has no captions.',
    };
    const result = await withOrganization(applicationDatabase, context, (transaction) =>
      talent.operations.reportOwnLearningAccessBarrier(context, input, { transaction }));
    if (!result.ok) assert.fail(`The worker must see that support is needed: ${result.error.code}`);
    assert.deepEqual({
      assignmentReference: result.value.assignmentReference,
      accessBarrier: result.value.accessBarrier,
      status: result.value.status,
      supportNeeded: result.value.supportNeeded,
      workerPrincipalId: result.value.workerPrincipalId,
    }, {
      ...input,
      status: 'unresolved',
      supportNeeded: true,
      workerPrincipalId: workerId,
    });

    const withoutOrganization = await app.query('SELECT organization_id FROM talent.learning_access_barrier_reports');
    assert.equal(withoutOrganization.rowCount, 0, 'barrier reports must be hidden without an organization context');

    const visible = await withPoolOrganization(app, organizationA, (client) => client.query<{
      organization_id: string;
      worker_principal_id: string;
      assignment_reference: string;
      access_barrier: string;
      status: string;
    }>(`SELECT organization_id, worker_principal_id, assignment_reference, access_barrier, status
      FROM talent.learning_access_barrier_reports`));
    assert.deepEqual(visible.rows, [{
      organization_id: organizationA,
      worker_principal_id: workerId,
      assignment_reference: input.assignmentReference,
      access_barrier: input.accessBarrier,
      status: 'unresolved',
    }]);

    const hiddenFromOtherOrganization = await withPoolOrganization(app, organizationB, (client) =>
      client.query('SELECT organization_id FROM talent.learning_access_barrier_reports'));
    assert.equal(hiddenFromOtherOrganization.rowCount, 0, 'another organization must not see the worker access-barrier report');
  } finally {
    if (organizationIds.length > 0) {
      await owner.query('DELETE FROM organization.workspaces WHERE organization_id = ANY($1::uuid[])', [organizationIds]);
    }
    await Promise.all([owner.end(), app.end(), applicationDatabase?.close()]);
  }
});
