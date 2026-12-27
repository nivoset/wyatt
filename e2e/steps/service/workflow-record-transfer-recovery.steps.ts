import { expect } from '@playwright/test';
import { Given, When, Then } from '../../support/fixtures';
import { WorkforceScenario } from '../../support/workforce-scenario';

Given('a transfer fails, requiring human review', async ({ workforceScenario }) => {
  await workforceScenario.setUpAwaitingBusinessDecision();
  expect(await workforceScenario.authorizeBusinessTransfer(45_000)).toEqual({ ok: true, value: true });
  expect(await workforceScenario.decideBusinessApproval()).toMatchObject({ ok: true });
  expect(await workforceScenario.sendBusinessTransfer()).toMatchObject({ ok: true });
  expect(await workforceScenario.acknowledgeBusinessTransfer(true)).toEqual({ ok: true, value: true });
  expect(await workforceScenario.readBusinessTransferExceptions()).toEqual({ ok: true, value: [] });

  await workforceScenario.submitBusinessRequestForApproval('WORKFLOW-202');
  expect(await workforceScenario.authorizeBusinessTransfer()).toEqual({ ok: true, value: true });
  expect(await workforceScenario.decideBusinessApproval()).toMatchObject({ ok: true });
  expect(await workforceScenario.markBusinessTransferFailed()).toEqual({ ok: true, value: true });
});

When('the integration administrator reviews unresolved exchange work', async ({ workforceScenario }) => {
  expect(await workforceScenario.readBusinessTransferExceptions()).toMatchObject({ ok: true });
  expect(await workforceScenario.readBusinessTransferExceptions('without_permission')).toEqual({ ok: false, error: { code: 'forbidden' } });
  expect(await workforceScenario.readBusinessTransferExceptions('unrelated')).toEqual({ ok: true, value: [] });
});

Then('the failed record is distinguishable from completed transfers', async ({ workforceScenario }) => {
  expect(await workforceScenario.readBusinessTransferExceptions()).toMatchObject({
    ok: true, value: [{ ...workforceScenario.currentBusinessTransferTarget, status: 'failed' }],
  });
});

Then('its owner, along with the next review action, is visible', async ({ workforceScenario }) => {
  const exception = await workforceScenario.readBusinessTransferExceptions();
  expect(exception).toEqual({
    ok: true,
    value: [{
      ...workforceScenario.currentBusinessTransferTarget,
      status: 'failed', reportedAt: expect.any(Date), ownerPrincipalId: workforceScenario.businessTransferOwnerId,
      nextAction: 'confirm_recovery_with_recipient',
    }],
  });
  expect(await workforceScenario.readBusinessTransferExceptions('recipient')).toEqual(exception);
  expect(await workforceScenario.approveBusinessTransferRecovery(workforceScenario.currentBusinessTransferTarget)).toEqual({ ok: true, value: true });
  expect(await workforceScenario.readBusinessTransferExceptions()).toMatchObject({
    ok: true, value: [{ nextAction: 'send_approved_recovery' }],
  });
  expect(await workforceScenario.readBusinessTransferExceptions('owner', true)).toMatchObject({
    ok: true, value: [{ nextAction: 'review_transfer_authorization' }],
  });
  expect(await workforceScenario.sendBusinessTransfer()).toMatchObject({ ok: true });
  expect(await workforceScenario.readBusinessTransferExceptions()).toEqual({ ok: true, value: [] });
});

Given('a transfer outcome is uncertain, creating a risk of duplicate work if the action is repeated', async ({ workforceScenario }) => {
  await workforceScenario.setUpAwaitingBusinessDecision();
  expect(await workforceScenario.authorizeBusinessTransfer(45_000)).toEqual({ ok: true, value: true });
  expect(await workforceScenario.decideBusinessApproval()).toMatchObject({ ok: true });
  expect(await workforceScenario.sendBusinessTransfer()).toMatchObject({ ok: true });
  expect(await workforceScenario.acknowledgeBusinessTransfer(true)).toEqual({ ok: true, value: true });
  workforceScenario.exchangeRecords.push(workforceScenario.currentBusinessTransferTarget);

  await workforceScenario.submitBusinessRequestForApproval('WORKFLOW-202');
  expect(await workforceScenario.authorizeBusinessTransfer()).toEqual({ ok: true, value: true });
  expect(await workforceScenario.decideBusinessApproval()).toMatchObject({ ok: true });
  workforceScenario.exchangeRecords.push(workforceScenario.currentBusinessTransferTarget);
});

When("the integration administrator checks the receiver's record before authorizing a retry", async ({ workforceScenario }) => {
  const target = workforceScenario.currentBusinessTransferTarget;
  expect(await workforceScenario.reviewBusinessTransferPriorOutcome(target)).toEqual({
    ok: true, value: { outcome: 'unconfirmed', retryAvailable: false },
  });
  expect(await workforceScenario.approveBusinessTransferRecovery(target)).toEqual({ ok: false, error: { code: 'conflict' } });
  expect(await workforceScenario.markBusinessTransferFailed()).toEqual({ ok: true, value: true });
  expect(await workforceScenario.reviewBusinessTransferPriorOutcome(target, true)).toEqual({ ok: false, error: { code: 'not_found' } });
});

Then('the administrator can distinguish an already completed action from an unreceived record', async ({ workforceScenario }) => {
  const [received, unreceived] = workforceScenario.exchangeRecords;
  expect(await workforceScenario.reviewBusinessTransferPriorOutcome(received)).toEqual({
    ok: true, value: { outcome: 'received', status: 'acknowledged', retryAvailable: false },
  });
  expect(await workforceScenario.reviewBusinessTransferPriorOutcome(unreceived)).toEqual({
    ok: true, value: { outcome: 'unreceived', retryAvailable: false },
  });
});

Then('a retry is available only when policy permits it, after the outcome is confirmed', async ({ workforceScenario }) => {
  const [received, unreceived] = workforceScenario.exchangeRecords;
  expect(await workforceScenario.approveBusinessTransferRecovery(received)).toEqual({ ok: false, error: { code: 'conflict' } });
  expect(await workforceScenario.sendBusinessTransfer(true, false, 0, received.requestId)).toEqual({ ok: false, error: { code: 'conflict' } });
  expect(await workforceScenario.sendBusinessTransfer()).toEqual({ ok: false, error: { code: 'conflict' } });
  expect(await workforceScenario.approveBusinessTransferRecovery(unreceived, true, true)).toEqual({ ok: false, error: { code: 'conflict' } });
  expect(await workforceScenario.approveBusinessTransferRecovery(unreceived)).toEqual({ ok: true, value: true });
  expect(await workforceScenario.reviewBusinessTransferPriorOutcome(unreceived)).toEqual({
    ok: true, value: { outcome: 'unreceived', retryAvailable: true },
  });
  expect(await workforceScenario.reviewBusinessTransferPriorOutcome(unreceived, false, true)).toEqual({
    ok: true, value: { outcome: 'unreceived', retryAvailable: false },
  });
  expect(await workforceScenario.sendBusinessTransfer(true, true)).toEqual({ ok: false, error: { code: 'conflict' } });
  expect(await workforceScenario.sendBusinessTransfer()).toMatchObject({ ok: true });
  expect(await workforceScenario.reviewBusinessTransferPriorOutcome(unreceived)).toEqual({
    ok: true, value: { outcome: 'received', status: 'awaiting_acknowledgement', retryAvailable: false },
  });
});

Given('exchanges are pending acknowledgement or exception review', async ({ workforceScenario }) => {
  await workforceScenario.setUpAwaitingBusinessDecision();
  expect(await workforceScenario.authorizeBusinessTransfer(15_000)).toEqual({ ok: true, value: true });
  expect(await workforceScenario.decideBusinessApproval()).toMatchObject({ ok: true });
  expect(await workforceScenario.sendBusinessTransfer()).toMatchObject({ ok: true });
  expect(await workforceScenario.acknowledgeBusinessTransfer(true)).toEqual({ ok: true, value: true });
  workforceScenario.exchangeRecords.push(workforceScenario.currentBusinessTransferTarget);

  for (const [requestReference, deadline] of [['WORKFLOW-202', 30_000], ['WORKFLOW-203', 45_000]] as const) {
    await workforceScenario.submitBusinessRequestForApproval(requestReference);
    expect(await workforceScenario.authorizeBusinessTransfer(deadline)).toEqual({ ok: true, value: true });
    expect(await workforceScenario.decideBusinessApproval()).toMatchObject({ ok: true });
    expect(await workforceScenario.sendBusinessTransfer()).toMatchObject({ ok: true });
    workforceScenario.exchangeRecords.push(workforceScenario.currentBusinessTransferTarget);
  }

  await workforceScenario.submitBusinessRequestForApproval('WORKFLOW-204');
  expect(await workforceScenario.authorizeBusinessTransfer()).toEqual({ ok: true, value: true });
  expect(await workforceScenario.decideBusinessApproval()).toMatchObject({ ok: true });
  expect(await workforceScenario.markBusinessTransferFailed()).toEqual({ ok: true, value: true });
  workforceScenario.exchangeRecords.push(workforceScenario.currentBusinessTransferTarget);
});

When('the integration administrator reviews exchange status', async ({ workforceScenario }) => {
  expect(await workforceScenario.readBusinessTransferMonitoring(30_000)).toMatchObject({ ok: true });
  expect(await workforceScenario.readBusinessTransferMonitoring(30_000, 'without_permission')).toEqual({ ok: false, error: { code: 'forbidden' } });
  expect(await workforceScenario.readBusinessTransferMonitoring(30_000, 'unrelated')).toEqual({ ok: true, value: [] });
});

Then('overdue exchanges are distinguishable from unresolved exchanges; completed exchanges have a separate status', async ({ workforceScenario }) => {
  const [completed, overdue, pending, failed] = workforceScenario.exchangeRecords;
  const ownerPrincipalId = workforceScenario.businessTransferOwnerId;
  expect(await workforceScenario.readBusinessTransferMonitoring(29_999)).toMatchObject({
    ok: true,
    value: expect.arrayContaining([expect.objectContaining({
      ...overdue, status: 'unresolved', detail: 'awaiting_acknowledgement',
    })]),
  });
  expect(await workforceScenario.readBusinessTransferMonitoring(30_000)).toEqual({
    ok: true,
    value: expect.arrayContaining([
      { ...completed, ownerPrincipalId, status: 'completed', detail: 'acknowledged' },
      { ...overdue, ownerPrincipalId, status: 'overdue', detail: 'awaiting_acknowledgement' },
      { ...pending, ownerPrincipalId, status: 'unresolved', detail: 'awaiting_acknowledgement' },
      { ...failed, ownerPrincipalId, status: 'unresolved', detail: 'failed' },
    ]),
  });
});

Then('the responsible owner can be identified', async ({ workforceScenario }) => {
  const monitoring = await workforceScenario.readBusinessTransferMonitoring(30_000);
  if (!monitoring.ok) throw new Error('Expected exchange monitoring entries');
  expect(monitoring.value).toHaveLength(4);
  expect(monitoring.value.map(entry => entry.ownerPrincipalId)).toEqual(Array(4).fill(workforceScenario.businessTransferOwnerId));
  expect(await workforceScenario.readBusinessTransferMonitoring(30_000, 'recipient')).toEqual(monitoring);
});
