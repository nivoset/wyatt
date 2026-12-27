import { expect } from '@playwright/test';
import { Given, When, Then } from '../../support/fixtures';

Given('an approved invoice has a rejected payment result', async ({ financeScenario }) => {
  await financeScenario.setUpContractorInvoice();
  await financeScenario.submitContractorInvoice();
  expect(await financeScenario.recordInvoicePaymentRejection()).toEqual({ ok: false, error: { code: 'conflict' } });
  expect(await financeScenario.returnContractorInvoice()).toEqual({ ok: true, value: true });
  expect(await financeScenario.approveContractorInvoice()).toEqual({ ok: false, error: { code: 'conflict' } });
  expect(await financeScenario.correctContractorInvoice()).toEqual({ ok: true, value: true });
  expect(await financeScenario.approveContractorInvoice()).toEqual({ ok: true, value: true });
  expect(await financeScenario.returnContractorInvoice()).toEqual({ ok: false, error: { code: 'conflict' } });
  expect(await financeScenario.recordInvoicePaymentRejection(false)).toEqual({ ok: false, error: { code: 'forbidden' } });
  expect(await financeScenario.recordInvoicePaymentRejection()).toEqual({ ok: true, value: true });
  expect(await financeScenario.recordInvoicePaymentRejection()).toEqual({ ok: false, error: { code: 'conflict' } });
});

When('the contractor checks the invoice payment status', async ({ financeScenario }) => {
  await financeScenario.readContractorInvoiceStatus();
});

Then('the contractor can see that payment has not completed, plus any next action communicated to them', async ({ financeScenario }) => {
  expect(financeScenario.ownContractorInvoice).toMatchObject({
    ok: true,
    value: {
      status: 'approved',
      amountMinor: financeScenario.invoiceCorrection.amountMinor,
      payment: {
        status: 'rejected',
        nextAction: financeScenario.invoicePaymentNextAction,
        recordedAt: expect.any(Date),
      },
    },
  });
  expect(financeScenario.otherContractorInvoice).toEqual({ ok: false, error: { code: 'not_found' } });
});

Given('an approved reimbursement has a rejected payment result', async ({ financeScenario }) => {
  await financeScenario.setUpClaimForWorkflowReview();
  expect(await financeScenario.recordReimbursementRejection()).toEqual({ ok: false, error: { code: 'conflict' } });
  await financeScenario.decideExpenseClaim('approved', 'The expense is eligible for reimbursement');
  expect(await financeScenario.recordReimbursementRejection()).toEqual({ ok: true, value: true });
  expect(await financeScenario.recordReimbursementRejection()).toEqual({ ok: false, error: { code: 'conflict' } });
});

When('finance reviews the payment exception', async ({ financeScenario }) => {
  expect(await financeScenario.readReimbursementException(false)).toEqual({ ok: false, error: { code: 'forbidden' } });
  financeScenario.reimbursementPaymentException = await financeScenario.readReimbursementException(true);
});

Then('the payment status plus reason are visible; the reimbursement is not shown as successfully paid', async ({ financeScenario }) => {
  expect(financeScenario.reimbursementPaymentException).toMatchObject({
    ok: true,
    value: {
      status: 'rejected',
      reason: financeScenario.reimbursementRejectionReason,
      recordedAt: expect.any(Date),
    },
  });
  await financeScenario.reviewExpenseDecision();
  expect(financeScenario.reviewedClaim).toMatchObject({ ok: true, value: { reviewStatus: 'approved' } });
});

Given("an invoice has passed the organization's required review", async ({ financeScenario }) => {
  await financeScenario.approveSupplierInvoice();
  const invoice = await financeScenario.readSupplierInvoiceAccounting();
  expect(invoice).toMatchObject({ ok: true, value: { ...financeScenario.supplierInvoice, status: 'approved' } });
  if (invoice.ok) expect(invoice.value.accounting).toBeUndefined();
});

When('an authorized finance user records its accounting treatment', async ({ financeScenario }) => {
  expect(await financeScenario.accountForSupplierInvoice(false)).toEqual({ ok: false, error: { code: 'forbidden' } });
  expect(await financeScenario.accountForSupplierInvoice()).toEqual({ ok: true, value: true });
  expect(await financeScenario.accountForSupplierInvoice()).toEqual({ ok: false, error: { code: 'conflict' } });
});

Then('the invoice status alongside the resulting accounting record can be reviewed', async ({ financeScenario }) => {
  expect(await financeScenario.readSupplierInvoiceAccounting()).toMatchObject({
    ok: true,
    value: {
      ...financeScenario.supplierInvoice,
      status: 'approved',
      accounting: { accountCode: financeScenario.supplierInvoiceAccountCode, recordedAt: expect.any(Date) },
    },
  });
});

Given('payment activity alongside accounting records exists for a reporting period', async ({ financeScenario }) => {
  await financeScenario.recordReconciliationSources();
  expect(await financeScenario.readPaymentReconciliation()).toEqual({ ok: false, error: { code: 'not_found' } });
});

When('an authorized finance user reconciles the records', async ({ financeScenario }) => {
  expect(await financeScenario.reconcilePayments(false)).toEqual({ ok: false, error: { code: 'forbidden' } });
  expect(await financeScenario.reconcilePayments()).toEqual({ ok: true, value: true });
  expect(await financeScenario.reconcilePayments()).toEqual({ ok: false, error: { code: 'conflict' } });
});

Then('unmatched items plus reconciliation results are visible for follow-up', async ({ financeScenario }) => {
  expect(await financeScenario.readPaymentReconciliation()).toEqual({
    ok: true,
    value: {
      ...financeScenario.reconciliationPeriod,
      reconciledAt: expect.any(Date),
      matched: [{ payment: financeScenario.matchedPayment, accounting: financeScenario.matchedAccounting }],
      unmatchedPayments: [financeScenario.unmatchedPayment, financeScenario.mismatchedPayment],
      unmatchedAccounting: [financeScenario.mismatchedAccounting, financeScenario.unmatchedAccounting],
    },
  });
});

Given('a posted accounting entry is found to be incorrect', async ({ financeScenario }) => {
  await financeScenario.recordPostedEntry();
  expect(await financeScenario.readPostedEntryHistory()).toEqual({
    ok: true,
    value: { original: { ...financeScenario.postedEntry, recordedAt: expect.any(Date) } },
  });
});

When('an authorized finance user records a correction under the applicable accounting policy', async ({ financeScenario }) => {
  expect(await financeScenario.correctPostedEntry(false)).toEqual({ ok: false, error: { code: 'forbidden' } });
  expect(await financeScenario.correctPostedEntry(true, financeScenario.postedEntry.amountMinor)).toEqual({
    ok: false, error: { code: 'conflict' },
  });
  expect(await financeScenario.correctPostedEntry()).toEqual({ ok: true, value: true });
  expect(await financeScenario.correctPostedEntry(true, 11000)).toEqual({ ok: false, error: { code: 'conflict' } });
});

Then('the original entry, correction, reason, alongside approval history remain reviewable', async ({ financeScenario }) => {
  expect(await financeScenario.readPostedEntryHistory()).toEqual({
    ok: true,
    value: {
      original: { ...financeScenario.postedEntry, recordedAt: expect.any(Date) },
      correction: { ...financeScenario.accountingCorrection, recordedAt: expect.any(Date) },
    },
  });
});

Given('an authorized finance user selects a reporting period alongside a reporting currency', async ({ financeScenario }) => {
  await financeScenario.setUpFinancialReportSources();
});

When('the user prepares a financial report', async ({ financeScenario }) => {
  expect(await financeScenario.prepareFinancialReport(['finance.accounting.history.read'])).toEqual({
    ok: false, error: { code: 'forbidden' },
  });
  expect(await financeScenario.prepareFinancialReport(['finance.report.prepare'])).toEqual({
    ok: true,
    value: { ...financeScenario.financialReportSelection, currencyBasis: 'recorded_currency', sources: [] },
  });
  financeScenario.financialReport = await financeScenario.prepareFinancialReport([
    'finance.report.prepare', 'finance.accounting.history.read',
  ]);
});

Then('the report shows its period, currency basis, plus source records available to that user', async ({ financeScenario }) => {
  expect(financeScenario.financialReport).toEqual({
    ok: true,
    value: {
      ...financeScenario.financialReportSelection,
      currencyBasis: 'recorded_currency',
      sources: [
        {
          kind: 'original_posting',
          ledgerReference: financeScenario.postedEntry.ledgerReference,
          approvalReference: financeScenario.postedEntry.approvalReference,
          amountMinor: financeScenario.postedEntry.amountMinor,
          recordedAt: expect.any(Date),
        },
        {
          kind: 'posting_correction',
          ledgerReference: financeScenario.postedEntry.ledgerReference,
          approvalReference: financeScenario.accountingCorrection.approvalReference,
          amountMinor: financeScenario.accountingCorrection.correctedAmountMinor,
          recordedAt: expect.any(Date),
        },
      ],
    },
  });
});

Given('an organization acquires an asset for work use', async ({ financeScenario }) => {
  await financeScenario.setUpWorkAssetAcquisition();
});

When('an authorized user records its acquisition with the assigned custodian', async ({ financeScenario }) => {
  expect(await financeScenario.recordWorkAsset(false)).toEqual({ ok: false, error: { code: 'forbidden' } });
  expect(await financeScenario.recordWorkAsset(true, ' ')).toEqual({ ok: false, error: { code: 'invalid_input' } });
  expect(await financeScenario.recordWorkAsset()).toEqual({ ok: true, value: expect.any(String) });
  expect(await financeScenario.recordWorkAsset(true, 'OTHER-CUSTODIAN')).toEqual({ ok: false, error: { code: 'conflict' } });
});

Then("the asset's accounting classification alongside its custody record can be reviewed", async ({ financeScenario }) => {
  expect(await financeScenario.readWorkAsset(false)).toEqual({ ok: false, error: { code: 'forbidden' } });
  expect(await financeScenario.readWorkAsset()).toEqual({
    ok: true,
    value: { ...financeScenario.workAsset, id: expect.any(String), recordedAt: expect.any(Date) },
  });
});
