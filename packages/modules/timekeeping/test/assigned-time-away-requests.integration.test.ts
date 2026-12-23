import { strict as assert } from 'node:assert';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { createDatabase, withOrganization } from '@wyatt/db';
import { migrateModule } from '@wyatt/db/migrate';
import type { ExecutionContext } from '@wyatt/kernel';
import { organizationMigrations } from '@wyatt/organization/migrations';
import { workforceMigrations } from '@wyatt/workforce/migrations';
import { createTimekeepingModule } from '../src/index.js';
import { timekeepingMigrations } from '../src/migrations.js';

const ownerUrl = process.env.DATABASE_OWNER_URL;
const appUrl = process.env.DATABASE_APP_URL;
if (!ownerUrl || !appUrl) throw new Error('DATABASE_OWNER_URL and DATABASE_APP_URL are required for assigned time-away integration tests');

test('assigned time-away queue requires both permission and assignment, isolates workspace, blocks self approval, and decides once', async () => {
  await migrateModule(ownerUrl, 'organization', organizationMigrations);
  await migrateModule(ownerUrl, 'workforce', workforceMigrations);
  await migrateModule(ownerUrl, 'timekeeping', timekeepingMigrations);
  const owner = createDatabase(ownerUrl);
  const app = createDatabase(appUrl);
  const orgA = randomUUID() as ExecutionContext['organizationId'];
  const orgB = randomUUID() as ExecutionContext['organizationId'];
  const ops = createTimekeepingModule().operations;
  const ctx = (organizationId: ExecutionContext['organizationId'], id: string, permissions: string[]): ExecutionContext => ({
    organizationId, principal: { id: id as ExecutionContext['principal']['id'], kind: 'user', permissions }, now: new Date('2027-04-01T12:00:00Z'),
  });
  const employee = ctx(orgA, 'employee-a', ['timekeeping.time_away.submit.own', 'timekeeping.time_away.read.own']);
  const employeeOtherWorkspace = ctx(orgB, 'employee-c', ['timekeeping.time_away.submit.own']);
  const selfApprover = ctx(orgA, 'employee-b', ['timekeeping.time_away.assigned.decide']);
  const manager = ctx(orgA, 'manager-a', ['timekeeping.time_away.assigned.decide']);
  const unrelatedManager = ctx(orgA, 'manager-b', ['timekeeping.time_away.assigned.decide']);
  const managerC = ctx(orgA, 'manager-c', ['timekeeping.time_away.assigned.decide']);
  const broadOnly = ctx(orgA, 'broad-only', ['timekeeping.time_away.decide']);
  const admin = ctx(orgA, 'workspace-admin', ['timekeeping.time_away.assignment.create']);
  const otherWorkspaceAdmin = ctx(orgB, 'workspace-admin-b', ['timekeeping.time_away.assignment.create']);
  const otherWorkspaceManager = ctx(orgB, 'manager-a', ['timekeeping.time_away.assigned.decide']);
  const workspaces = [orgA, orgB];
  try {
    for (const org of workspaces) {
      await withOrganization(owner, { organizationId: org }, async (_tx, client) => {
        await client.query(`INSERT INTO organization.workspaces (organization_id, name, primary_operating_jurisdiction, created_by_principal_id) VALUES ($1, 'Assigned time-away test', 'United States', 'creator')`, [org]);
        if (org === orgA) {
          const profileId = randomUUID();
          await client.query(`INSERT INTO workforce.employee_profiles
            (organization_id, id, person_id, display_name, role, manager_id, engagement_category, occupation, job_title)
            VALUES ($1, $2, 'employee-person', 'Avery Chen', 'Employee', 'manager', 'employee', 'Operations', 'Coordinator')`, [org, profileId]);
          await client.query(`INSERT INTO workforce.employee_profile_account_links
            (organization_id, employee_profile_id, employee_principal_id, linked_by_principal_id, linked_at)
            VALUES ($1, $2, 'employee-a', 'creator', '2027-04-01')`, [org, profileId]);
        }
      });
      const admin = ctx(org, 'creator', ['timekeeping.time_away.policy.register']);
      assert.deepEqual(await withOrganization(app, admin, tx => ops.registerTimeAwayPolicy(admin, { policyReference: 'leave' }, { transaction: tx })), { ok: true, value: true });
    }
    const requestA = await withOrganization(app, employee, tx => ops.submitTimeAwayRequest(employee, { requestReference: 'leave-a', policyReference: 'leave', startDate: '2027-04-12', endDate: '2027-04-13' }, { transaction: tx }));
    assert.equal(requestA.ok, true);
    const employeeB = ctx(orgA, 'employee-b', ['timekeeping.time_away.submit.own']);
    const requestB = await withOrganization(app, employeeB, tx => ops.submitTimeAwayRequest(employeeB, { requestReference: 'leave-b', policyReference: 'leave', startDate: '2027-04-14', endDate: '2027-04-15' }, { transaction: tx }));
    const requestC = await withOrganization(app, employee, tx => ops.submitTimeAwayRequest(employee, { requestReference: 'leave-c-reassign', policyReference: 'leave', startDate: '2027-04-18', endDate: '2027-04-19' }, { transaction: tx }));
    const requestD = await withOrganization(app, employee, tx => ops.submitTimeAwayRequest(employee, { requestReference: 'leave-d-concurrent-reassign', policyReference: 'leave', startDate: '2027-04-20', endDate: '2027-04-21' }, { transaction: tx }));
    const requestE = await withOrganization(app, employee, tx => ops.submitTimeAwayRequest(employee, { requestReference: 'leave-e-decision-reassign-race', policyReference: 'leave', startDate: '2027-04-22', endDate: '2027-04-23' }, { transaction: tx }));
  const requestOtherOrg = await withOrganization(app, employeeOtherWorkspace, tx => ops.submitTimeAwayRequest(employeeOtherWorkspace, { requestReference: 'leave-other', policyReference: 'leave', startDate: '2027-04-16', endDate: '2027-04-17' }, { transaction: tx }));
    assert.ok(requestA.ok && requestB.ok && requestC.ok && requestD.ok && requestE.ok && requestOtherOrg.ok);
    if (!requestA.ok || !requestB.ok || !requestC.ok || !requestD.ok || !requestE.ok || !requestOtherOrg.ok) return;
    assert.deepEqual(await withOrganization(app, admin, tx => ops.assignTimeAwayRequestDecision(admin, { requestId: requestA.value, approverPrincipalId: 'manager-a' }, { transaction: tx })), { ok: true, value: true });
    assert.deepEqual(await withOrganization(app, admin, tx => ops.assignTimeAwayRequestDecision(admin, { requestId: requestB.value, approverPrincipalId: 'employee-b' }, { transaction: tx })), { ok: false, error: { code: 'conflict' } });
    assert.deepEqual(await withOrganization(app, admin, tx => ops.assignTimeAwayRequestDecision(admin, { requestId: requestB.value, approverPrincipalId: 'manager-b' }, { transaction: tx })), { ok: true, value: true });
    assert.deepEqual(await withOrganization(app, admin, tx => ops.assignTimeAwayRequestDecision(admin, { requestId: requestB.value, approverPrincipalId: 'manager-b' }, { transaction: tx })), { ok: false, error: { code: 'conflict' } });
    assert.deepEqual(await withOrganization(app, admin, tx => ops.assignTimeAwayRequestDecision(admin, { requestId: requestC.value, approverPrincipalId: 'manager-a' }, { transaction: tx })), { ok: true, value: true });
    assert.deepEqual(await withOrganization(app, admin, tx => ops.assignTimeAwayRequestDecision(admin, { requestId: requestD.value, approverPrincipalId: 'manager-a' }, { transaction: tx })), { ok: true, value: true });
    assert.deepEqual(await withOrganization(app, admin, tx => ops.assignTimeAwayRequestDecision(admin, { requestId: requestE.value, approverPrincipalId: 'manager-a' }, { transaction: tx })), { ok: true, value: true });
    assert.deepEqual(await withOrganization(app, manager, tx => ops.assignTimeAwayRequestDecision(manager, { requestId: requestB.value, approverPrincipalId: 'manager-b' }, { transaction: tx })), { ok: false, error: { code: 'forbidden' } });
    assert.deepEqual(await withOrganization(app, admin, tx => ops.reassignTimeAwayRequestDecision(admin, {
      requestId: requestC.value, currentApproverPrincipalId: 'manager-a', newApproverPrincipalId: 'manager-b',
    }, { transaction: tx })), { ok: true, value: true });
    assert.deepEqual(await withOrganization(app, manager, tx => ops.reassignTimeAwayRequestDecision(manager, {
      requestId: requestC.value, currentApproverPrincipalId: 'manager-b', newApproverPrincipalId: 'manager-c',
    }, { transaction: tx })), { ok: false, error: { code: 'forbidden' } });
    assert.deepEqual(await withOrganization(app, admin, tx => ops.reassignTimeAwayRequestDecision(admin, {
      requestId: requestC.value, currentApproverPrincipalId: 'manager-a', newApproverPrincipalId: 'manager-c',
    }, { transaction: tx })), { ok: false, error: { code: 'conflict' } });
    assert.deepEqual(await withOrganization(app, otherWorkspaceAdmin, tx => ops.reassignTimeAwayRequestDecision(otherWorkspaceAdmin, {
      requestId: requestC.value, currentApproverPrincipalId: 'manager-b', newApproverPrincipalId: 'manager-c',
    }, { transaction: tx })), { ok: false, error: { code: 'conflict' } });
    assert.deepEqual(await withOrganization(app, admin, tx => ops.reassignTimeAwayRequestDecision(admin, {
      requestId: requestC.value, currentApproverPrincipalId: 'manager-b', newApproverPrincipalId: employee.principal.id,
    }, { transaction: tx })), { ok: false, error: { code: 'conflict' } });
    const competingReassignments = await Promise.all([
      withOrganization(app, admin, tx => ops.reassignTimeAwayRequestDecision(admin, {
        requestId: requestD.value, currentApproverPrincipalId: 'manager-a', newApproverPrincipalId: 'manager-b',
      }, { transaction: tx })),
      withOrganization(app, admin, tx => ops.reassignTimeAwayRequestDecision(admin, {
        requestId: requestD.value, currentApproverPrincipalId: 'manager-a', newApproverPrincipalId: 'manager-c',
      }, { transaction: tx })),
    ]);
    assert.equal(competingReassignments.filter(result => result.ok).length, 1);
    assert.equal(competingReassignments.filter(result => !result.ok && result.error.code === 'conflict').length, 1);
    const managerBQueue = await withOrganization(app, unrelatedManager, tx => ops.listAssignedPendingTimeAwayRequests(unrelatedManager, {}, { transaction: tx }));
    const managerCQueue = await withOrganization(app, managerC, tx => ops.listAssignedPendingTimeAwayRequests(managerC, {}, { transaction: tx }));
    assert.ok(managerBQueue.ok && managerCQueue.ok);
    if (!managerBQueue.ok || !managerCQueue.ok) return;
    assert.equal(managerBQueue.value.some(({ id }) => id === requestC.value), true);
    assert.equal(Number(managerBQueue.value.some(({ id }) => id === requestD.value)) + Number(managerCQueue.value.some(({ id }) => id === requestD.value)), 1);
    const decisionVersusReassignment = await Promise.all([
      withOrganization(app, admin, tx => ops.reassignTimeAwayRequestDecision(admin, {
        requestId: requestE.value, currentApproverPrincipalId: 'manager-a', newApproverPrincipalId: 'manager-b',
      }, { transaction: tx })),
      withOrganization(app, manager, tx => ops.decideAssignedTimeAwayRequest(manager, {
        requestId: requestE.value, decision: 'approved',
      }, { transaction: tx })),
    ]);
    assert.equal(decisionVersusReassignment.filter(result => result.ok).length, 1);
    assert.equal(decisionVersusReassignment.filter(result => !result.ok && result.error.code === 'conflict').length, 1);
    const terminalState = await withOrganization(owner, { organizationId: orgA }, (_tx, client) => client.query<{
      assigned_approver_principal_id: string; decision: string | null; decided_by: string | null;
    }>(`SELECT assignment.assigned_approver_principal_id, decision.decision, decision.decided_by
      FROM timekeeping.time_away_approval_assignments assignment
      LEFT JOIN timekeeping.time_away_decisions decision
        ON decision.organization_id = assignment.organization_id AND decision.request_id = assignment.request_id
      WHERE assignment.organization_id = $1 AND assignment.request_id = $2`, [orgA, requestE.value]));
    assert.equal(terminalState.rows.length, 1);
    const terminal = terminalState.rows[0]!;
    if (terminal.decision === null) assert.equal(terminal.assigned_approver_principal_id, 'manager-b');
    else {
      assert.equal(terminal.decision, 'approved');
      assert.equal(terminal.decided_by, 'manager-a');
      assert.equal(terminal.assigned_approver_principal_id, 'manager-a');
    }
    const requestEInManagerBQueue = await withOrganization(app, unrelatedManager, tx =>
      ops.listAssignedPendingTimeAwayRequests(unrelatedManager, {}, { transaction: tx }));
    assert.ok(requestEInManagerBQueue.ok);
    if (requestEInManagerBQueue.ok) {
      assert.equal(requestEInManagerBQueue.value.some(({ id }) => id === requestE.value), decisionVersusReassignment[0]!.ok);
    }
    assert.deepEqual(await withOrganization(app, manager, tx => ops.decideAssignedTimeAwayRequest(manager, { requestId: requestC.value, decision: 'approved' }, { transaction: tx })), { ok: false, error: { code: 'conflict' } });
    assert.deepEqual(await withOrganization(app, unrelatedManager, tx => ops.decideAssignedTimeAwayRequest(unrelatedManager, { requestId: requestC.value, decision: 'approved' }, { transaction: tx })), { ok: true, value: true });
    assert.deepEqual(await withOrganization(app, admin, tx => ops.reassignTimeAwayRequestDecision(admin, {
      requestId: requestC.value, currentApproverPrincipalId: 'manager-b', newApproverPrincipalId: 'manager-c',
    }, { transaction: tx })), { ok: false, error: { code: 'conflict' } });
    const queue = await withOrganization(app, manager, tx => ops.listAssignedPendingTimeAwayRequests(manager, {}, { transaction: tx }));
    assert.equal(queue.ok, true);
    if (!queue.ok) return;
    assert.deepEqual(queue.value.map(r => [r.id, r.employeeName]), [[requestA.value, 'Avery Chen']]);
    const remainingManagerBQueue = await withOrganization(app, unrelatedManager, tx => ops.listAssignedPendingTimeAwayRequests(unrelatedManager, {}, { transaction: tx }));
    assert.ok(remainingManagerBQueue.ok);
    if (remainingManagerBQueue.ok) {
      assert.equal(remainingManagerBQueue.value.some(({ id }) => id === requestB.value), true);
      assert.equal(remainingManagerBQueue.value.some(({ id }) => id === requestC.value), false);
      assert.equal(remainingManagerBQueue.value.some(({ id }) => id === requestD.value), managerBQueue.value.some(({ id }) => id === requestD.value));
    }
    assert.deepEqual(await withOrganization(app, broadOnly, tx => ops.listAssignedPendingTimeAwayRequests(broadOnly, {}, { transaction: tx })), { ok: false, error: { code: 'forbidden' } });
    assert.deepEqual(await withOrganization(app, otherWorkspaceManager, tx => ops.listAssignedPendingTimeAwayRequests(otherWorkspaceManager, {}, { transaction: tx })), { ok: true, value: [] });
    assert.deepEqual(await withOrganization(app, employee, tx => ops.decideAssignedTimeAwayRequest(employee, { requestId: requestB.value, decision: 'approved' }, { transaction: tx })), { ok: false, error: { code: 'forbidden' } });
    assert.deepEqual(await withOrganization(app, selfApprover, tx => ops.decideAssignedTimeAwayRequest(selfApprover, { requestId: requestB.value, decision: 'approved' }, { transaction: tx })), { ok: false, error: { code: 'conflict' } });
    assert.deepEqual(await withOrganization(app, manager, tx => ops.decideAssignedTimeAwayRequest(manager, { requestId: requestB.value, decision: 'approved' }, { transaction: tx })), { ok: false, error: { code: 'conflict' } });
    const concurrentDecisions = await Promise.all([1, 2].map(() => withOrganization(app, manager, tx =>
      ops.decideAssignedTimeAwayRequest(manager, { requestId: requestA.value, decision: 'approved' }, { transaction: tx }))));
    assert.equal(concurrentDecisions.filter(result => result.ok).length, 1);
    assert.equal(concurrentDecisions.filter(result => !result.ok && result.error.code === 'conflict').length, 1);
    assert.deepEqual(await withOrganization(app, manager, tx => ops.decideAssignedTimeAwayRequest(manager, { requestId: requestA.value, decision: 'approved' }, { transaction: tx })), { ok: false, error: { code: 'conflict' } });
    assert.deepEqual(await withOrganization(app, manager, tx => ops.listAssignedPendingTimeAwayRequests(manager, {}, { transaction: tx })), { ok: true, value: [] });
    const decision = await withOrganization(owner, { organizationId: orgA }, (_tx, client) => client.query<{ decided_by: string }>('SELECT decided_by FROM timekeeping.time_away_decisions WHERE organization_id=$1 AND request_id=$2', [orgA, requestA.value]));
    assert.equal(decision.rows[0]?.decided_by, 'manager-a');
  } finally {
    for (const org of workspaces) await withOrganization(owner, { organizationId: org }, async (_tx, client) => {
      await client.query('DELETE FROM organization.workspaces WHERE organization_id=$1', [org]);
    });
    await Promise.all([owner.close(), app.close()]);
  }
});
