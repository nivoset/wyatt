import { strict as assert } from 'node:assert';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { createDatabase, withOrganization } from '@wyatt/db';
import type { ExecutionContext } from '@wyatt/kernel';
import { migrateModule } from '@wyatt/db/migrate';
import { organizationMigrations } from '@wyatt/organization/migrations';
import { createWyattApplication } from '@wyatt/service';
import { timekeepingMigrations } from '../src/migrations.js';

const ownerUrl = process.env.DATABASE_OWNER_URL;
const appUrl = process.env.DATABASE_APP_URL;
if (!ownerUrl || !appUrl) throw new Error('DATABASE_OWNER_URL and DATABASE_APP_URL are required for timekeeping correction integration tests');

test('an authorized approver declines a pending correction with a reason while the employee sees decision history and the submitted shift stays unchanged', async () => {
  await migrateModule(ownerUrl, 'organization', organizationMigrations);
  await migrateModule(ownerUrl, 'timekeeping', timekeepingMigrations);
  const owner = createDatabase(ownerUrl);
  const app = createDatabase(appUrl);
  const organizationId = randomUUID() as ExecutionContext['organizationId'];

  try {
    await withOrganization(owner, { organizationId }, async (_transaction, client) => {
      await client.query(
        `INSERT INTO organization.workspaces (organization_id, name, primary_operating_jurisdiction, created_by_principal_id)
         VALUES ($1, 'Timekeeping decline test', 'United States', $2)`,
        [organizationId, `creator-${organizationId}`],
      );
    });

    const wyatt = createWyattApplication({ database: app, organizationBaseDomain: 'example.test' });
    const now = new Date('2026-01-15T00:00:00.000Z');
    const employeeContext: ExecutionContext = {
      organizationId,
      principal: {
        id: 'employee-decline-test' as ExecutionContext['principal']['id'],
        kind: 'user',
        permissions: [
          'timekeeping.shift.record',
          'timekeeping.shift.correction.request.own',
          'timekeeping.shift.correction.read.own',
        ],
      },
      now,
    };
    const submitted = await wyatt.modules.timekeeping.recordWorkedShift(employeeContext, {
      startedAt: '2026-01-14T09:00:00.000Z',
      endedAt: '2026-01-14T17:30:00.000Z',
      unpaidBreakMinutes: 30,
    });
    assert.equal(submitted.ok, true);
    if (!submitted.ok) return;

    const request = await wyatt.modules.timekeeping.requestWorkedShiftCorrection(employeeContext, {
      workedShiftId: submitted.value.id,
      startedAt: '2026-01-14T08:45:00.000Z',
      endedAt: '2026-01-14T17:45:00.000Z',
      unpaidBreakMinutes: 45,
      reason: 'The submitted start and end times do not match the employee time record.',
    });
    assert.equal(request.ok, true);
    if (!request.ok) return;

    const reason = 'The submitted shift values cannot be confirmed from the available time record.';
    const selfDecision = await wyatt.modules.timekeeping.declineWorkedShiftCorrection({
      ...employeeContext,
      principal: {
        ...employeeContext.principal,
        permissions: ['timekeeping.shift.correction.decline'],
      },
    }, { correctionRequestId: request.value.id, reason });
    assert.deepEqual(selfDecision, { ok: false, error: { code: 'forbidden' } });

    const reviewerContext: ExecutionContext = {
      ...employeeContext,
      principal: {
        id: 'approver-decline-test' as ExecutionContext['principal']['id'],
        kind: 'user',
        permissions: [
          'timekeeping.shift.correction.review',
          'timekeeping.shift.correction.decline',
        ],
      },
    };
    const declined = await wyatt.modules.timekeeping.declineWorkedShiftCorrection(reviewerContext, {
      correctionRequestId: request.value.id,
      reason,
    });
    assert.equal(declined.ok, true);
    if (!declined.ok) return;
    assert.equal(declined.value.status, 'declined');
    assert.equal(declined.value.reason, request.value.reason);
    assert.deepEqual(declined.value.decisionHistory.map(({ eventType }) => eventType), ['requested', 'declined']);
    assert.equal(declined.value.decisionHistory[1]?.reason, reason);

    const employeeView = await wyatt.modules.timekeeping.getOwnWorkedShiftCorrection(employeeContext, {
      correctionRequestId: request.value.id,
    });
    assert.deepEqual(employeeView, declined);

    const repeatedDecline = await wyatt.modules.timekeeping.declineWorkedShiftCorrection(reviewerContext, {
      correctionRequestId: request.value.id,
      reason,
    });
    assert.deepEqual(repeatedDecline, { ok: false, error: { code: 'conflict' } });
    const noLongerPending = await wyatt.modules.timekeeping.getPendingWorkedShiftCorrection(
      reviewerContext,
      { correctionRequestId: request.value.id },
    );
    assert.deepEqual(noLongerPending, { ok: false, error: { code: 'not_found' } });

    const original = await withOrganization(app, { organizationId }, async (_transaction, client) =>
      client.query<{
        started_at: string;
        ended_at: string;
        unpaid_break_minutes: number;
        status: string;
      }>(
        'SELECT started_at, ended_at, unpaid_break_minutes, status FROM timekeeping.worked_shifts WHERE organization_id=$1 AND id=$2',
        [organizationId, submitted.value.id],
      ),
    );
    assert.deepEqual(original.rows, [{
      started_at: '2026-01-14T09:00:00.000Z',
      ended_at: '2026-01-14T17:30:00.000Z',
      unpaid_break_minutes: 30,
      status: 'submitted',
    }]);
  } finally {
    await owner.pool.query('DELETE FROM organization.workspaces WHERE organization_id=$1', [organizationId]);
    await Promise.all([owner.close(), app.close()]);
  }
});
