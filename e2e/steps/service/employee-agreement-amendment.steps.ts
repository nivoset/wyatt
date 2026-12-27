import { randomUUID } from 'node:crypto';
import { expect } from '@playwright/test';
import { Given, When, Then } from '../../support/fixtures';
import type { WorkforceScenario } from '../../support/workforce-scenario';
import { draftTerms, prepareRequestedEmployeeSignature, signatureName } from './employee-agreement-step-helpers';

const proposedAmendedTerms = 'Proposed schedule of 37.5 hours per week, with responsibilities listed in the role description.';

Given('an employee has an existing agreement alongside a proposed amendment', async ({ workforceScenario }) => {
  await prepareRequestedEmployeeSignature(workforceScenario);
  expect(await workforceScenario.proposeEmployeeAgreementAmendment(proposedAmendedTerms)).toEqual({
    ok: false, error: { code: 'not_found' },
  });
  expect(await workforceScenario.signEmployeeAgreement(signatureName)).toMatchObject({ ok: true });
  expect(await workforceScenario.proposeEmployeeAgreementAmendment(proposedAmendedTerms, false)).toEqual({
    ok: false, error: { code: 'forbidden' },
  });
  const proposal = await workforceScenario.proposeEmployeeAgreementAmendment(proposedAmendedTerms);
  if (!proposal.ok) throw new Error('Expected a proposed employee agreement amendment');
  expect(await workforceScenario.readOwnEmployeeAgreementAmendment()).toEqual({ ok: false, error: { code: 'not_found' } });
  expect(await workforceScenario.publishEmployeeAgreementAmendment()).toEqual({ ok: false, error: { code: 'conflict' } });
  expect(await workforceScenario.approveEmployeeAgreementVersion(proposal.value)).toMatchObject({
    ok: true, value: { requestDecision: 'approved' },
  });
  expect(await workforceScenario.publishEmployeeAgreementAmendment(false)).toEqual({ ok: false, error: { code: 'forbidden' } });
  expect(await workforceScenario.publishEmployeeAgreementAmendment()).toEqual({ ok: true, value: true });
});

When('the employee reviews the amendment', async ({ workforceScenario }) => {
  expect(await workforceScenario.readOwnEmployeeAgreementAmendment('unlinked')).toEqual({ ok: false, error: { code: 'not_found' } });
  expect(await workforceScenario.readOwnEmployeeAgreementAmendment('other_organization')).toEqual({
    ok: false, error: { code: 'not_found' },
  });
});

Then('the proposed terms are distinguishable from the existing agreement; the amendment is not presented as effective solely because it was prepared.', async ({ workforceScenario }) => {
  expect(await workforceScenario.readOwnEmployeeAgreementAmendment()).toEqual({
    ok: true, value: {
      agreementId: workforceScenario.employeeAgreementId, amendmentId: workforceScenario.employeeAgreementAmendmentId,
      existingTerms: draftTerms.proposedTerms, proposedTerms: proposedAmendedTerms,
      status: 'proposed', effectiveTiming: 'unknown', legalEffect: 'requires_assessment',
    },
  });
  expect(await workforceScenario.readOwnEmployeeAgreementTerms()).toMatchObject({
    ok: true, value: { proposedTerms: draftTerms.proposedTerms, responseStatus: 'response_received' },
  });
  expect(await workforceScenario.readOwnEmployeeAgreementSignature()).toMatchObject({
    ok: true, value: { agreementId: workforceScenario.employeeAgreementId, status: 'signed' },
  });
});
