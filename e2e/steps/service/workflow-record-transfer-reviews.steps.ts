import { expect } from '@playwright/test';
import { Given, When, Then } from '../../support/fixtures';
import { WorkforceScenario } from '../../support/workforce-scenario';

Given('a sent record has no acknowledgement by the agreed review point', async ({ workforceScenario }) => {
  await workforceScenario.setUpAwaitingBusinessDecision();
  expect(await workforceScenario.authorizeBusinessTransfer(30_000)).toEqual({ ok: true, value: true });
  expect(await workforceScenario.decideBusinessApproval()).toMatchObject({ ok: true });
  expect(await workforceScenario.sendBusinessTransfer()).toMatchObject({ ok: true });
  expect(await workforceScenario.readOutstandingBusinessTransfers(false)).toEqual({ ok: true, value: [] });
});

When('the integration administrator reviews outstanding transfers', async ({ workforceScenario }) => {
  expect(await workforceScenario.readOutstandingBusinessTransfers(true)).toEqual({
    ok: true,
    value: [expect.objectContaining({ reviewBy: workforceScenario.transferReviewBy })],
  });
});

Then('the record is visible as unresolved rather than confirmed complete', async ({ workforceScenario }) => {
  expect(await workforceScenario.readOutstandingBusinessTransfers(true)).toMatchObject({
    ok: true,
    value: [{ status: 'unresolved' }],
  });
});

Then('the responsible team can identify the next recovery action', async ({ workforceScenario }) => {
  const result = await workforceScenario.readBusinessTransferResult();
  if (!result.ok) throw new Error('Expected a visible transfer result');
  expect(await workforceScenario.readOutstandingBusinessTransfers(true)).toEqual({
    ok: true,
    value: [{
      transferId: result.value.transferId,
      status: 'unresolved',
      sentAt: result.value.sentAt,
      reviewBy: workforceScenario.transferReviewBy,
      nextAction: 'confirm_receipt_with_recipient',
    }],
  });
  expect(await workforceScenario.acknowledgeBusinessTransfer(false)).toEqual({ ok: false, error: { code: 'conflict' } });
  expect(await workforceScenario.acknowledgeBusinessTransfer(true)).toEqual({ ok: true, value: true });
  expect(await workforceScenario.readOutstandingBusinessTransfers(true)).toEqual({ ok: true, value: [] });
  expect(await workforceScenario.readBusinessTransferResult()).toMatchObject({
    ok: true,
    value: { status: 'acknowledged', acknowledgedAt: workforceScenario.transferReviewBy },
  });
});

Given('a transfer may have been received already or arrives after its business deadline', async ({ workforceScenario }) => {
  const alreadyReceived = new WorkforceScenario();
  try {
    await alreadyReceived.setUpAwaitingBusinessDecision();
    expect(await alreadyReceived.authorizeBusinessTransfer(45_000, 30_000)).toEqual({ ok: true, value: true });
    expect(await alreadyReceived.decideBusinessApproval()).toMatchObject({ ok: true });
    const sent = await alreadyReceived.sendBusinessTransfer();
    if (!sent.ok) throw new Error('Expected a sent transfer');
    expect(await alreadyReceived.acknowledgeBusinessTransfer(true, true)).toEqual({ ok: false, error: { code: 'conflict' } });
    expect(await alreadyReceived.acknowledgeBusinessTransfer(true)).toEqual({ ok: true, value: true });
    const originalReceipt = await alreadyReceived.readBusinessTransferResult();
    expect(originalReceipt).toMatchObject({
      ok: true, value: { transferId: sent.value, status: 'acknowledged', acknowledgedAt: alreadyReceived.transferReviewBy },
    });
    expect(await alreadyReceived.sendBusinessTransfer()).toEqual({ ok: false, error: { code: 'conflict' } });
    expect(await alreadyReceived.acknowledgeBusinessTransfer(true)).toEqual({ ok: false, error: { code: 'conflict' } });
    expect(await alreadyReceived.readBusinessTransferResult()).toEqual(originalReceipt);
  } finally {
    await alreadyReceived.close();
  }

  await workforceScenario.setUpAwaitingBusinessDecision();
  expect(await workforceScenario.authorizeBusinessTransfer(45_000, 30_000)).toEqual({ ok: true, value: true });
  expect(await workforceScenario.decideBusinessApproval()).toMatchObject({ ok: true });
  expect(await workforceScenario.sendBusinessTransfer(true, false, 31_000)).toMatchObject({ ok: true });
});

When('the integration administrator reconciles it with the receiving team', async ({ workforceScenario }) => {
  expect(await workforceScenario.acknowledgeBusinessTransfer(true)).toEqual({ ok: false, error: { code: 'conflict' } });
  expect(await workforceScenario.acknowledgeBusinessTransfer(false, true)).toEqual({ ok: false, error: { code: 'conflict' } });
  expect(await workforceScenario.acknowledgeBusinessTransfer(true, true)).toEqual({ ok: true, value: true });
});

Then('the existing receipt or the late-arrival decision is visible', async ({ workforceScenario }) => {
  const outcome = await workforceScenario.readBusinessTransferResult();
  expect(outcome).toEqual({
    ok: true,
    value: {
      transferId: expect.any(String), status: 'late_rejected', sentAt: expect.any(Date),
      decidedAt: workforceScenario.transferReviewBy,
    },
  });
  expect(await workforceScenario.readBusinessTransferResult(true)).toEqual(outcome);
});

Then('the record is not presented as a confirmed new business action without reconciliation', async ({ workforceScenario }) => {
  const outcome = await workforceScenario.readBusinessTransferResult();
  expect(await workforceScenario.sendBusinessTransfer(true, false, 46_000)).toEqual({ ok: false, error: { code: 'conflict' } });
  expect(await workforceScenario.acknowledgeBusinessTransfer(true, true)).toEqual({ ok: false, error: { code: 'conflict' } });
  expect(await workforceScenario.readBusinessTransferResult()).toEqual(outcome);
  expect(await workforceScenario.readOutstandingBusinessTransfers(true)).toEqual({ ok: true, value: [] });
});

Given('the receiving team reports that a transferred value has an unsupported format or a different business meaning', async ({ workforceScenario }) => {
  await workforceScenario.setUpAwaitingBusinessDecision();
  expect(await workforceScenario.authorizeBusinessTransfer()).toEqual({ ok: true, value: true });
  expect(await workforceScenario.decideBusinessApproval()).toMatchObject({ ok: true });
  expect(await workforceScenario.sendBusinessTransfer()).toMatchObject({ ok: true });
  expect(await workforceScenario.reportBusinessTransferMismatch(false)).toEqual({ ok: false, error: { code: 'conflict' } });
  expect(await workforceScenario.reportBusinessTransferMismatch()).toEqual({ ok: true, value: true });
});

When('the integration administrator reviews the disputed record with both business owners', async ({ workforceScenario }) => {
  const dispute = await workforceScenario.readBusinessTransferMismatch('sender');
  expect(dispute).toEqual({
    ok: true,
    value: {
      transferId: expect.any(String), field: 'businessArea', originalValue: workforceScenario.businessRequest.businessArea,
      reason: 'different_meaning', status: 'unresolved',
    },
  });
  expect(await workforceScenario.readBusinessTransferMismatch('recipient')).toEqual(dispute);
  expect(await workforceScenario.readBusinessTransferMismatch('unrelated')).toEqual({ ok: false, error: { code: 'not_found' } });
});

const correctedBusinessArea = 'Facilities Operations';

Then('the record remains visibly unresolved until an authorized correction or mapping decision is recorded', async ({ workforceScenario }) => {
  expect(await workforceScenario.resolveBusinessTransferMismatch(correctedBusinessArea, true)).toEqual({ ok: false, error: { code: 'conflict' } });
  expect(await workforceScenario.resolveBusinessTransferMismatch(' ')).toEqual({ ok: false, error: { code: 'invalid_input' } });
  expect(await workforceScenario.readBusinessTransferMismatch('sender')).toMatchObject({ ok: true, value: { status: 'unresolved' } });
  expect(await workforceScenario.resolveBusinessTransferMismatch(correctedBusinessArea)).toEqual({ ok: true, value: true });
  expect(await workforceScenario.resolveBusinessTransferMismatch('Another value')).toEqual({ ok: false, error: { code: 'conflict' } });
});

Then('the original value remains available to authorized reviewers; the agreed disposition remains available to them as well', async ({ workforceScenario }) => {
  const dispute = await workforceScenario.readBusinessTransferMismatch('sender');
  expect(dispute).toEqual({
    ok: true,
    value: {
      transferId: expect.any(String), field: 'businessArea', originalValue: workforceScenario.businessRequest.businessArea,
      reason: 'different_meaning', status: 'resolved', correctedValue: correctedBusinessArea, decidedAt: expect.any(Date),
    },
  });
  expect(await workforceScenario.readBusinessTransferMismatch('recipient')).toEqual(dispute);
  expect(await workforceScenario.readBusinessTransferInbox()).toMatchObject({
    ok: true, value: { record: { businessArea: workforceScenario.businessRequest.businessArea } },
  });
});

Given('the permission for a record transfer has been revoked before the transfer is authorized', async ({ workforceScenario }) => {
  await workforceScenario.setUpAwaitingBusinessDecision();
  expect(await workforceScenario.authorizeBusinessTransfer()).toEqual({ ok: true, value: true });
  expect(await workforceScenario.revokeBusinessTransferPermission(false)).toEqual({ ok: false, error: { code: 'forbidden' } });
  expect(await workforceScenario.readBusinessTransferBlock()).toEqual({ ok: false, error: { code: 'not_found' } });
  expect(await workforceScenario.revokeBusinessTransferPermission()).toEqual({ ok: true, value: true });
  expect(await workforceScenario.decideBusinessApproval()).toMatchObject({ ok: true });
});

When('the integration administrator reviews the pending transfer', async ({ workforceScenario }) => {
  expect(await workforceScenario.readBusinessTransferBlock()).toMatchObject({
    ok: true, value: { status: 'blocked', reason: 'permission_revoked' },
  });
});

Then('the record is not sent under the revoked permission', async ({ workforceScenario }) => {
  expect(await workforceScenario.sendBusinessTransfer()).toEqual({ ok: false, error: { code: 'conflict' } });
  expect(await workforceScenario.authorizeBusinessTransfer()).toEqual({ ok: false, error: { code: 'conflict' } });
  expect(await workforceScenario.sendBusinessTransfer()).toEqual({ ok: false, error: { code: 'conflict' } });
});

Then('the responsible team can see the transfer block, with the access reviewer identified', async ({ workforceScenario }) => {
  const block = await workforceScenario.readBusinessTransferBlock();
  expect(block).toEqual({
    ok: true,
    value: {
      status: 'blocked', reason: 'permission_revoked', revokedAt: expect.any(Date),
      accessReviewerPrincipalId: workforceScenario.transferAccessReviewerId,
    },
  });
  expect(await workforceScenario.readBusinessTransferBlock('recipient')).toEqual(block);
  expect(await workforceScenario.readBusinessTransferBlock('unrelated')).toEqual({ ok: false, error: { code: 'not_found' } });
});

Given('some records in a transfer group have acknowledgements while others have failed', async ({ workforceScenario }) => {
  await workforceScenario.setUpAwaitingBusinessDecision();
  expect(await workforceScenario.authorizeBusinessTransfer(45_000)).toEqual({ ok: true, value: true });
  expect(await workforceScenario.decideBusinessApproval()).toMatchObject({ ok: true });
  expect(await workforceScenario.sendBusinessTransfer()).toMatchObject({ ok: true });
  expect(await workforceScenario.acknowledgeBusinessTransfer(true)).toEqual({ ok: true, value: true });
  expect(await workforceScenario.markBusinessTransferFailed()).toEqual({ ok: false, error: { code: 'conflict' } });
  workforceScenario.exchangeRecords.push(workforceScenario.currentBusinessTransferTarget);

  for (const reference of ['WORKFLOW-202', 'WORKFLOW-203']) {
    await workforceScenario.submitBusinessRequestForApproval(reference);
    expect(await workforceScenario.authorizeBusinessTransfer()).toEqual({ ok: true, value: true });
    expect(await workforceScenario.decideBusinessApproval()).toMatchObject({ ok: true });
    expect(await workforceScenario.markBusinessTransferFailed()).toEqual({ ok: true, value: true });
    workforceScenario.exchangeRecords.push(workforceScenario.currentBusinessTransferTarget);
  }
});

When('the integration administrator reconciles the group', async ({ workforceScenario }) => {
  const [acknowledged, approvedForRecovery] = workforceScenario.exchangeRecords;
  expect(await workforceScenario.reconcileBusinessTransferGroup(true)).toEqual({ ok: false, error: { code: 'not_found' } });
  expect(await workforceScenario.approveBusinessTransferRecovery(acknowledged)).toEqual({ ok: false, error: { code: 'conflict' } });
  expect(await workforceScenario.sendBusinessTransfer(true, false, 0, approvedForRecovery.requestId)).toEqual({ ok: false, error: { code: 'conflict' } });
  expect(await workforceScenario.approveBusinessTransferRecovery(approvedForRecovery, false)).toEqual({ ok: false, error: { code: 'conflict' } });
  expect(await workforceScenario.approveBusinessTransferRecovery(approvedForRecovery)).toEqual({ ok: true, value: true });
});

Then('acknowledged records are distinguishable from failed records', async ({ workforceScenario }) => {
  const [acknowledged, approvedForRecovery, held] = workforceScenario.exchangeRecords;
  expect(await workforceScenario.reconcileBusinessTransferGroup()).toEqual({
    ok: true,
    value: [
      { ...acknowledged, status: 'acknowledged', availableForRecovery: false },
      { ...approvedForRecovery, status: 'failed', availableForRecovery: true },
      { ...held, status: 'failed', availableForRecovery: false },
    ],
  });
  expect(await workforceScenario.reconcileBusinessTransferGroup(false, true)).toMatchObject({
    ok: true, value: [{ availableForRecovery: false }, { availableForRecovery: false }, { availableForRecovery: false }],
  });
});

Then('only records approved for recovery are available for a further transfer', async ({ workforceScenario }) => {
  const [acknowledged, approvedForRecovery, held] = workforceScenario.exchangeRecords;
  for (const record of [acknowledged, held]) {
    expect(await workforceScenario.sendBusinessTransfer(true, false, 0, record.requestId)).toEqual({ ok: false, error: { code: 'conflict' } });
  }
  expect(await workforceScenario.sendBusinessTransfer(true, false, 0, approvedForRecovery.requestId)).toMatchObject({ ok: true });
  expect(await workforceScenario.sendBusinessTransfer(true, false, 0, approvedForRecovery.requestId)).toEqual({ ok: false, error: { code: 'conflict' } });
  expect(await workforceScenario.reconcileBusinessTransferGroup()).toMatchObject({
    ok: true, value: [
      { status: 'acknowledged', availableForRecovery: false },
      { status: 'awaiting_acknowledgement', availableForRecovery: false },
      { status: 'failed', availableForRecovery: false },
    ],
  });
});
