import { strict as assert } from 'node:assert';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { createDatabase, withOrganization } from '@wyatt/db';
import { migrateModule } from '@wyatt/db/migrate';
import type { ExecutionContext, OrganizationId, PrincipalId } from '@wyatt/kernel';
import { organizationMigrations } from '@wyatt/organization/migrations';
import { workforceMigrations } from '@wyatt/workforce/migrations';
import { getEmployeeEvidenceForReview, listAssignedEmployeeEvidence } from '../src/application/employee-evidence.js';
import { listOwnContractorOnboardings } from '../src/application/list-own-contractor-onboardings.js';
import { PostgresContractorOnboardingRepository } from '../src/infrastructure/postgres-contractor-onboarding-repository.js';
import { PostgresEmployeeEvidenceRepository } from '../src/infrastructure/postgres-employee-evidence-repository.js';
import { onboardingMigrations } from '../src/migrations.js';

function requiredDatabaseUrl(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required for the assigned employee evidence integration test`);
  return value;
}

test('DASHBOARD-002 HR dashboard lists assigned starter paperwork and scopes its detail', async () => {
  const ownerUrl = requiredDatabaseUrl('DATABASE_OWNER_URL');
  const appUrl = requiredDatabaseUrl('DATABASE_APP_URL');
  await migrateModule(ownerUrl, 'organization', organizationMigrations);
  await migrateModule(ownerUrl, 'workforce', workforceMigrations);
  await migrateModule(ownerUrl, 'onboarding', onboardingMigrations);

  const owner = createDatabase(ownerUrl);
  const app = createDatabase(appUrl);
  const organizationA = randomUUID() as OrganizationId;
  const organizationB = randomUUID() as OrganizationId;
  const requestedId = randomUUID();
  const submittedId = randomUUID();
  const safetyId = randomUUID();
  const otherStarterId = randomUUID();
  const submittedDocumentReference = randomUUID();
  const otherReviewerId = randomUUID();
  const otherOrganizationId = randomUUID();
  const futureId = randomUUID();
  const ownOnboardingId = randomUUID();
  const context: ExecutionContext = {
    organizationId: organizationA,
    principal: { id: 'reviewer-a' as PrincipalId, kind: 'user', permissions: ['onboarding.employee.evidence.review'] },
    now: new Date('2027-01-10T12:00:00Z'),
  };

  try {
    for (const organizationId of [organizationA, organizationB]) {
      await withOrganization(app, { organizationId }, async (_transaction, client) => {
        await client.query(`INSERT INTO organization.workspaces
          (organization_id, name, primary_operating_jurisdiction, created_by_principal_id)
          VALUES ($1, 'Example workspace', 'United States', 'reviewer-a')`, [organizationId]);
        const profileId = randomUUID();
        await client.query(`INSERT INTO workforce.employee_profiles
          (organization_id, id, person_id, display_name, role, manager_id, engagement_category, occupation, job_title)
          VALUES ($1, $2, $3, $4, 'Employee', 'manager', 'employee', 'Operations', 'Coordinator')`,
        [organizationId, profileId, `person-${organizationId}`, organizationId === organizationA ? 'Avery Chen' : 'Other Workspace Person']);
        await client.query(`INSERT INTO workforce.employee_profile_account_links
          (organization_id, employee_profile_id, employee_principal_id, linked_by_principal_id, linked_at)
          VALUES ($1, $2, 'starter-a', 'reviewer-a', '2027-01-01')`, [organizationId, profileId]);
        await client.query(`INSERT INTO onboarding.employee_onboarding_plans
          (organization_id, employee_principal_id, employment_approval_reference, starts_on, required_actions, prepared_at, prepared_by)
          VALUES ($1, 'starter-a', 'Approval 1', '2027-01-11', '[{"name":"Submit documents","instructions":"Use the organization instructions"}]', '2027-01-01', 'reviewer-a')`, [organizationId]);
        const requests = organizationId === organizationA
          ? [
              [requestedId, 'Eligibility evidence', 'reviewer-a', '2027-01-02', null, null, 'Case 41'],
              [submittedId, 'Identity evidence', 'reviewer-a', '2027-01-03', submittedDocumentReference, '2027-01-04', 'Case 42'],
              [safetyId, 'Safety checklist', 'reviewer-a', '2027-01-01', null, null, 'Case 42'],
              [otherReviewerId, 'Assigned elsewhere', 'reviewer-b', '2027-01-03', null, null, 'Case 42'],
              [futureId, 'Future requirement', 'reviewer-a', '2027-01-11', null, null, null],
            ]
          : [[otherOrganizationId, 'Another workspace requirement', 'reviewer-a', '2027-01-03', null, null, null]];
        for (const request of requests) {
          await client.query(`INSERT INTO onboarding.employee_evidence
            (organization_id, employee_principal_id, id, requirement, reviewer_principal_id, requested_at, document_reference, submitted_at, case_reference)
            VALUES ($1, 'starter-a', $2, $3, $4, $5, $6, $7, $8)`, [organizationId, ...request]);
        }
        if (organizationId === organizationA) {
          const otherProfileId = randomUUID();
          await client.query(`INSERT INTO workforce.employee_profiles
            (organization_id, id, person_id, display_name, role, manager_id, engagement_category, occupation, job_title)
            VALUES ($1, $2, 'other-starter-person', 'Jordan Lee', 'Employee', 'manager', 'employee', 'Operations', 'Coordinator')`,
          [organizationId, otherProfileId]);
          await client.query(`INSERT INTO workforce.employee_profile_account_links
            (organization_id, employee_profile_id, employee_principal_id, linked_by_principal_id, linked_at)
            VALUES ($1, $2, 'starter-b', 'reviewer-a', '2027-01-01')`, [organizationId, otherProfileId]);
          await client.query(`INSERT INTO onboarding.employee_onboarding_plans
            (organization_id, employee_principal_id, employment_approval_reference, starts_on, required_actions, prepared_at, prepared_by)
            VALUES ($1, 'starter-b', 'Approval 2', '2027-01-11', '[{"name":"Submit documents","instructions":"Use the organization instructions"}]', '2027-01-01', 'reviewer-a')`, [organizationId]);
          await client.query(`INSERT INTO onboarding.employee_evidence
            (organization_id, employee_principal_id, id, requirement, reviewer_principal_id, requested_at, case_reference)
            VALUES ($1, 'starter-b', $2, 'Other starter confidential form', 'reviewer-a', '2026-12-31', 'Case 43')`,
          [organizationId, otherStarterId]);
        }
        await client.query(`INSERT INTO onboarding.contractor_onboardings
          (organization_id, id, contractor_principal_id, work_state, start_date, status)
          VALUES ($1, $2, 'contractor-a', 'OR', '2027-01-12', 'pending'),
            ($1, $3, 'contractor-b', 'CA', '2027-01-11', 'pending')`,
        [organizationId, organizationId === organizationA ? ownOnboardingId : randomUUID(), randomUUID()]);
      });
    }

    const list = (ctx: ExecutionContext) =>
      withOrganization(app, ctx, (transaction) => listAssignedEmployeeEvidence(ctx, new PostgresEmployeeEvidenceRepository(transaction)));
    const readForReview = (ctx: ExecutionContext, requestId: string) =>
      withOrganization(app, ctx, (transaction) => getEmployeeEvidenceForReview(ctx, { requestId }, new PostgresEmployeeEvidenceRepository(transaction)));

    assert.deepEqual(await list(context), {
      ok: true,
      value: [
        { requestId: submittedId, employeePrincipalId: 'starter-a', requirement: 'Identity evidence', caseReference: 'Case 42', status: 'submitted', employeeName: 'Avery Chen' },
        { requestId: requestedId, employeePrincipalId: 'starter-a', requirement: 'Eligibility evidence', caseReference: 'Case 41', status: 'requested', employeeName: 'Avery Chen' },
        { requestId: safetyId, employeePrincipalId: 'starter-a', requirement: 'Safety checklist', caseReference: 'Case 42', status: 'requested', employeeName: 'Avery Chen' },
        { requestId: otherStarterId, employeePrincipalId: 'starter-b', requirement: 'Other starter confidential form', caseReference: 'Case 43', status: 'requested', employeeName: 'Jordan Lee' },
      ],
    });
    assert.deepEqual(await readForReview(context, submittedId), {
      ok: true,
      value: {
        requirement: 'Identity evidence',
        caseReference: 'Case 42',
        employeeName: 'Avery Chen',
        documentReference: submittedDocumentReference,
        status: 'submitted',
        reason: null,
      },
    });
    assert.deepEqual(await readForReview(context, otherReviewerId), {
      ok: false, error: { code: 'not_found' },
    });
    assert.deepEqual(await readForReview(context, otherOrganizationId), {
      ok: false, error: { code: 'not_found' },
    });
    assert.deepEqual(await list({ ...context, principal: { ...context.principal, permissions: [] } }), {
      ok: false, error: { code: 'forbidden' },
    });

    const contractor: ExecutionContext = {
      ...context, principal: { id: 'contractor-a' as PrincipalId, kind: 'user', permissions: [] },
    };
    const listOwn = (ctx: ExecutionContext) =>
      withOrganization(app, ctx, (transaction) => listOwnContractorOnboardings(ctx, new PostgresContractorOnboardingRepository(transaction)));
    assert.deepEqual(await listOwn(contractor), {
      ok: true, value: [{ id: ownOnboardingId, workState: 'OR', startDate: '2027-01-12', status: 'pending' }],
    });
    assert.deepEqual(await listOwn({ ...contractor, principal: { ...contractor.principal, kind: 'client' } }), {
      ok: false, error: { code: 'forbidden' },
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
