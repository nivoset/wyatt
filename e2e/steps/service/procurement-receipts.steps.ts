import { expect } from '@playwright/test';
import { Given, When, Then } from '../../support/fixtures';

Given('{int} safety glasses arrive; {int} are visibly damaged', async ({ procurementScenario }, delivered, damaged) => {
  await procurementScenario.setUpDamagedDelivery(delivered, damaged);
});

When('the receiver records the delivery condition', async ({ procurementScenario }) => {
  expect(await procurementScenario.receiveGoods(1, 'INVALID-DAMAGE', true, -1)).toEqual({
    ok: false, error: { code: 'invalid_input' },
  });
  expect(await procurementScenario.receiveDamagedDelivery()).toMatchObject({ ok: true });
  expect(await procurementScenario.receiveDamagedDelivery()).toEqual({ ok: false, error: { code: 'conflict' } });
});

Then('{int} accepted units, {int} disputed units are recorded separately for follow-up', async ({ procurementScenario }, accepted, disputed) => {
  expect(await procurementScenario.readReceivingOrder()).toEqual({
    ok: true,
    value: {
      orderReference: 'PO-104',
      itemReference: 'SAFETY-GLASSES',
      orderedQuantity: accepted + disputed,
      outstandingQuantity: disputed,
      receivedStockQuantity: String(accepted),
      receipts: [{
        orderReference: 'PO-104',
        receiptReference: procurementScenario.receiptReference,
        acceptedQuantity: accepted,
        disputedQuantity: disputed,
        receivedAt: expect.any(Date),
      }],
    },
  });
});

Given('the count shows {int} units while the recorded stock balance is {int}', async ({ procurementScenario }, counted, recorded) => {
  await procurementScenario.setUpStockCount(counted, recorded);
  expect(await procurementScenario.readReceivingOrder()).toMatchObject({
    ok: true, value: { receivedStockQuantity: String(recorded) },
  });
  expect(await procurementScenario.reportStockCount(true, recorded, 'MATCHING-COUNT')).toEqual({
    ok: false, error: { code: 'conflict' },
  });
});

When('the receiver submits the count discrepancy', async ({ procurementScenario }) => {
  expect(await procurementScenario.reportStockCount(false)).toEqual({ ok: false, error: { code: 'forbidden' } });
  expect(await procurementScenario.reportStockCount()).toEqual({ ok: true, value: true });
  expect(await procurementScenario.reportStockCount(true, 40)).toEqual({ ok: false, error: { code: 'conflict' } });
});

Then('the difference of {int} units is available for investigation; no cause is assumed', async ({ procurementScenario }, difference) => {
  expect(await procurementScenario.readStockCountDiscrepancy()).toEqual({
    ok: true,
    value: {
      countReference: procurementScenario.stockCountReference,
      orderReference: 'PO-104',
      itemReference: 'SAFETY-GLASSES',
      countedQuantity: 41,
      recordedStockQuantity: '45',
      difference: String(difference),
      status: 'pending_investigation',
      reportedAt: expect.any(Date),
    },
  });
  expect(await procurementScenario.readReceivingOrder()).toMatchObject({
    ok: true, value: { receivedStockQuantity: '45' },
  });
});

Given('a delivery truck is at a dock; the trailer can move while staff unload', async ({ procurementScenario }) => {
  await procurementScenario.setUpReceivingOrder(104, 12);
});

When('the receiver identifies the unsafe condition before unloading', async ({ procurementScenario }) => {
  expect(await procurementScenario.placeUnloadingHold()).toEqual({ ok: true, value: true });
});

Then('unloading does not proceed until the hazard is controlled under the site safety procedure', async ({ procurementScenario }) => {
  expect(await procurementScenario.readUnloadingHold()).toEqual({
    ok: true,
    value: { ...procurementScenario.unloadingHold, reportedAt: expect.any(Date) },
  });
  expect(await procurementScenario.clearUnloadingHold(false)).toEqual({ ok: false, error: { code: 'forbidden' } });
  expect(await procurementScenario.clearUnloadingHold(true, ' ')).toEqual({ ok: false, error: { code: 'invalid_input' } });
  expect(await procurementScenario.receiveGoods(12)).toEqual({ ok: false, error: { code: 'conflict' } });
  expect(await procurementScenario.readReceivingOrder()).toMatchObject({
    ok: true, value: { receipts: [], receivedStockQuantity: '0' },
  });
  expect(await procurementScenario.clearUnloadingHold(true)).toEqual({ ok: true, value: true });
  expect(await procurementScenario.clearUnloadingHold(true, 'REPLACEMENT-CLEARANCE')).toEqual({
    ok: false, error: { code: 'conflict' },
  });
  expect(await procurementScenario.readUnloadingHold()).toMatchObject({
    ok: true,
    value: {
      ...procurementScenario.unloadingHold,
      clearance: { clearanceReference: procurementScenario.unloadingClearanceReference, clearedAt: expect.any(Date) },
    },
  });
  expect(await procurementScenario.receiveGoods(12)).toMatchObject({ ok: true, value: { acceptedQuantity: 12 } });
});

Given('two suppliers have responded to a request for quotation for the same stated requirement', async ({ procurementScenario }) => {
  await procurementScenario.setUpRequester('procurement.supplier_evaluation.record');
});

When('the buyer records the evaluation against the published criteria', async ({ procurementScenario }) => {
  const evaluation = procurementScenario.supplierEvaluation;
  expect(await procurementScenario.recordSupplierEvaluation(evaluation, false)).toEqual({
    ok: false, error: { code: 'forbidden' },
  });
  const [first, ...otherResponses] = evaluation.responses;
  if (!first) throw new Error('Expected a supplier response to evaluate');
  expect(await procurementScenario.recordSupplierEvaluation({
    ...evaluation, responses: [{ ...first, assessments: first.assessments.slice(0, 1) }, ...otherResponses],
  })).toEqual({ ok: false, error: { code: 'invalid_input' } });
  expect(await procurementScenario.recordSupplierEvaluation({
    ...evaluation, recommendation: { ...evaluation.recommendation, supplierReference: 'SUP-NOT-EVALUATED' },
  })).toEqual({ ok: false, error: { code: 'invalid_input' } });
  expect(await procurementScenario.recordSupplierEvaluation()).toEqual({ ok: true, value: true });
  expect(await procurementScenario.recordSupplierEvaluation({
    ...evaluation, recommendation: { ...evaluation.recommendation, reason: 'Replacement recommendation' },
  })).toEqual({ ok: false, error: { code: 'conflict' } });
});

Then('the evaluation shows each response, its evidence; the resulting recommendation', async ({ procurementScenario }) => {
  expect(await procurementScenario.readSupplierEvaluation()).toEqual({
    ok: true,
    value: { ...procurementScenario.supplierEvaluation, recordedAt: expect.any(Date) },
  });
});

Given('a supplier review identifies a credible labor-risk allegation in its supply chain', async ({ procurementScenario }) => {
  await procurementScenario.setUpSupplierRiskFinding();
});

When('the buyer records the finding for due-diligence review', async ({ procurementScenario }) => {
  expect(await procurementScenario.escalateSupplierRisk(false)).toEqual({ ok: false, error: { code: 'forbidden' } });
  expect(await procurementScenario.escalateSupplierRisk(true, [])).toEqual({ ok: false, error: { code: 'invalid_input' } });
  expect(await procurementScenario.escalateSupplierRisk()).toEqual({ ok: true, value: true });
  expect(await procurementScenario.escalateSupplierRisk(true, ['REPLACEMENT-REPORT'])).toEqual({
    ok: false, error: { code: 'conflict' },
  });
});

Then('the finding, supporting evidence, the planned assessment or response are visible to the responsible reviewer', async ({ procurementScenario }) => {
  expect(await procurementScenario.readSupplierRiskFinding(false)).toEqual({ ok: false, error: { code: 'not_found' } });
  expect(await procurementScenario.readSupplierRiskFinding(true)).toEqual({
    ok: true,
    value: { ...procurementScenario.supplierRiskFinding, status: 'pending_due_diligence', recordedAt: expect.any(Date) },
  });
});
