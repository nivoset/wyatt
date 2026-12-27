import { expect } from '@playwright/test';
import { Given, When, Then } from '../../support/fixtures';

Given('a supplier has missed an agreed delivery date; the goods are needed for operations', async ({ procurementScenario }) => {
  await procurementScenario.setUpSupplierDeliveryFailure();
});

When('the buyer records the supplier failure', async ({ procurementScenario }) => {
  expect(await procurementScenario.recordSupplierDeliveryFailure(false)).toEqual({
    ok: false, error: { code: 'forbidden' },
  });
  expect(await procurementScenario.recordSupplierDeliveryFailure(true, { agreedDeliveryDate: '2026-01-01' })).toEqual({
    ok: false, error: { code: 'invalid_input' },
  });
  expect(await procurementScenario.recordSupplierDeliveryFailure(true, { orderReference: 'UNKNOWN-ORDER' })).toEqual({
    ok: false, error: { code: 'conflict' },
  });
  expect(await procurementScenario.recordSupplierDeliveryFailure()).toEqual({ ok: true, value: true });
  expect(await procurementScenario.recordSupplierDeliveryFailure(true, { supplierResponse: 'Replacement response' })).toEqual({
    ok: false, error: { code: 'conflict' },
  });
});

Then('the affected order, operational impact, supplier response, the unresolved recovery decision are visible', async ({ procurementScenario }) => {
  expect(await procurementScenario.readSupplierDeliveryFailure()).toEqual({
    ok: true,
    value: { ...procurementScenario.supplierDeliveryFailure, recoveryDecision: 'unresolved', recordedAt: expect.any(Date) },
  });
});

Given("a supplier's required insurance evidence has expired", async ({ procurementScenario }) => {
  await procurementScenario.setUpSupplierEvidence();
});

When('the buyer reviews the supplier record', async ({ procurementScenario }) => {
  expect(await procurementScenario.reviewSupplierEvidence(false)).toEqual({ ok: false, error: { code: 'forbidden' } });
  await procurementScenario.reviewSupplierEvidence();
});

Then('the record identifies expired evidence; purchasing restriction decision remains unresolved until policy is known', async ({ procurementScenario }) => {
  expect(procurementScenario.supplierEvidenceReview).toEqual({
    ok: true,
    value: {
      supplierId: procurementScenario.supplierEvidenceId,
      reviewedOn: '2026-01-01',
      evidence: [
        { ...procurementScenario.expiredInsurance, status: 'expired' },
        { ...procurementScenario.currentInsurance, status: 'current' },
      ],
      purchasingRestrictionDecision: 'unresolved',
    },
  });
});

Given('the supplier receives purchase order PO-{int} for {int} safety glasses', async ({ procurementScenario }, orderNumber, quantity) => {
  await procurementScenario.setUpSupplierOrder(orderNumber, quantity);
  expect(await procurementScenario.readSupplierOrder(false, false)).toEqual({ ok: false, error: { code: 'not_found' } });
  expect(await procurementScenario.readSupplierOrder(false)).toEqual({
    ok: true,
    value: { orderReference: `PO-${orderNumber}`, itemReference: 'SAFETY-GLASSES', orderedQuantity: quantity },
  });
});

When('the supplier confirms the order with a delivery date', async ({ procurementScenario }) => {
  expect(await procurementScenario.confirmSupplierOrder(false)).toEqual({ ok: false, error: { code: 'conflict' } });
  expect(await procurementScenario.confirmSupplierOrder(true, '2025-12-31')).toEqual({
    ok: false, error: { code: 'invalid_input' },
  });
  expect(await procurementScenario.confirmSupplierOrder(true)).toEqual({ ok: true, value: true });
  expect(await procurementScenario.confirmSupplierOrder(true, '2026-01-11')).toEqual({
    ok: false, error: { code: 'conflict' },
  });
});

Then("the buyer can see the supplier's confirmation with the stated delivery date", async ({ procurementScenario }) => {
  expect(await procurementScenario.readSupplierOrder(true)).toMatchObject({
    ok: true,
    value: {
      orderReference: 'PO-104',
      confirmation: { deliveryDate: procurementScenario.supplierOrderDeliveryDate, confirmedAt: expect.any(Date) },
    },
  });
});

Given('the supplier expects order PO-{int} to arrive after its agreed delivery date', async ({ procurementScenario }, orderNumber) => {
  await procurementScenario.setUpSupplierOrder(orderNumber, 12);
  expect(await procurementScenario.reportSupplierDeliveryDelay(true)).toEqual({ ok: false, error: { code: 'conflict' } });
  expect(await procurementScenario.confirmSupplierOrder(true)).toEqual({ ok: true, value: true });
});

When('the supplier reports the delay with a revised date', async ({ procurementScenario }) => {
  expect(await procurementScenario.reportSupplierDeliveryDelay(false)).toEqual({ ok: false, error: { code: 'conflict' } });
  expect(await procurementScenario.reportSupplierDeliveryDelay(true, procurementScenario.supplierOrderDeliveryDate)).toEqual({
    ok: false, error: { code: 'conflict' },
  });
  expect(await procurementScenario.reportSupplierDeliveryDelay(true)).toEqual({ ok: true, value: true });
  expect(await procurementScenario.reportSupplierDeliveryDelay(true)).toEqual({ ok: false, error: { code: 'conflict' } });
});

Then('the buyer can see the delay, revised date against PO-{int}', async ({ procurementScenario }, orderNumber) => {
  expect(await procurementScenario.readSupplierOrder(true)).toEqual({
    ok: true,
    value: {
      orderReference: `PO-${orderNumber}`,
      itemReference: 'SAFETY-GLASSES',
      orderedQuantity: 12,
      confirmation: { deliveryDate: procurementScenario.supplierOrderDeliveryDate, confirmedAt: expect.any(Date) },
      deliveryDelays: [{ revisedDeliveryDate: procurementScenario.revisedSupplierDeliveryDate, reportedAt: expect.any(Date) }],
    },
  });
});

Given('the supplier delivered {int} of the {int} units on PO-{int}', async ({ procurementScenario }, delivered, ordered, orderNumber) => {
  await procurementScenario.setUpDeliveredGoodsInvoice(orderNumber, ordered, delivered);
});

When('the supplier submits an invoice for the {int} delivered units', async ({ procurementScenario }, invoiced) => {
  expect(await procurementScenario.submitDeliveredGoodsInvoice(invoiced, 'UNASSIGNED-INVOICE', false)).toEqual({
    ok: false, error: { code: 'conflict' },
  });
  expect(await procurementScenario.submitDeliveredGoodsInvoice(invoiced + 1, 'EXCESS-INVOICE')).toEqual({
    ok: false, error: { code: 'conflict' },
  });
  const attempts = await Promise.all([
    procurementScenario.submitDeliveredGoodsInvoice(invoiced),
    procurementScenario.submitDeliveredGoodsInvoice(invoiced, 'CONCURRENT-INVOICE'),
  ]);
  expect(attempts.filter(result => result.ok)).toHaveLength(1);
  expect(attempts).toContainEqual({ ok: false, error: { code: 'conflict' } });
});

Then('the invoice is available for review against the order, recorded receipt', async ({ procurementScenario }) => {
  expect(await procurementScenario.readDeliveredGoodsInvoice(false)).toEqual({ ok: false, error: { code: 'forbidden' } });
  expect(await procurementScenario.readDeliveredGoodsInvoice()).toEqual({
    ok: true,
    value: {
      id: expect.any(String),
      orderReference: 'PO-104',
      receiptReference: procurementScenario.receiptReference,
      invoiceReference: procurementScenario.deliveredInvoiceReference,
      orderedQuantity: 12,
      acceptedReceiptQuantity: 8,
      invoicedQuantity: 8,
      amountMinor: 8000,
      currency: 'USD',
      status: 'pending_review',
      submittedAt: expect.any(Date),
    },
  });
});
