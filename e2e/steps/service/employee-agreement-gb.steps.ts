import { randomUUID } from 'node:crypto';
import { expect } from '@playwright/test';
import { Given, When, Then } from '../../support/fixtures';
import type { WorkforceScenario } from '../../support/workforce-scenario';
import { draftTerms, prepareRequestedEmployeeSignature, signatureName } from './employee-agreement-step-helpers';

const gbEmploymentFacts = {
  jurisdiction: 'great_britain', coverageConfirmed: true, employmentStartsOn: '2027-01-04',
} as const;
const gbWorkLocation = 'London, England';

Given('an employee is engaged in Great Britain', async ({ workforceScenario }) => {
  await workforceScenario.prepareOwnEmployeeProfile();
  const { employeeProfileId } = workforceScenario;
  if (!employeeProfileId) throw new Error('Expected a recorded employee profile');
  expect(await workforceScenario.recordEmployeeAgreementDraft({ ...draftTerms, workLocation: gbWorkLocation, employeeProfileId }))
    .toMatchObject({ ok: true });
});

When('a people operations administrator checks the employment documents', async ({ workforceScenario }) => {
  expect(await workforceScenario.reviewEmployeeWrittenParticulars(gbEmploymentFacts, 'unauthorized')).toEqual({
    ok: false, error: { code: 'forbidden' },
  });
  expect(await workforceScenario.reviewEmployeeWrittenParticulars(gbEmploymentFacts, 'other_organization')).toEqual({
    ok: false, error: { code: 'not_found' },
  });
});

Then('the administrator can identify whether the written particulars duty needs to be met by the first day; the agreement workflow does not itself establish legal compliance.', async ({ workforceScenario }) => {
  const recorded = { agreementId: workforceScenario.employeeAgreementId, statedWorkLocation: gbWorkLocation, compliance: 'not_verified' };
  expect(await workforceScenario.reviewEmployeeWrittenParticulars(gbEmploymentFacts)).toEqual({
    ok: true, value: { ...recorded, status: 'principal_statement_due_on_first_day', dueOn: gbEmploymentFacts.employmentStartsOn },
  });
  expect(await workforceScenario.reviewEmployeeWrittenParticulars({ ...gbEmploymentFacts, coverageConfirmed: false })).toEqual({
    ok: true, value: { ...recorded, status: 'scope_review_required' },
  });
  expect(await workforceScenario.reviewEmployeeWrittenParticulars({ ...gbEmploymentFacts, employmentStartsOn: '2020-04-05' })).toEqual({
    ok: true, value: { ...recorded, status: 'scope_review_required' },
  });
  expect(await workforceScenario.reviewEmployeeWrittenParticulars({ ...gbEmploymentFacts, jurisdiction: 'other' })).toEqual({
    ok: true, value: { ...recorded, status: 'outside_review_scope' },
  });
});

Given('the employee has reviewed an agreement required for the employment arrangement', async ({ workforceScenario }) => {
  await prepareRequestedEmployeeSignature(workforceScenario);
  expect(await workforceScenario.readOwnEmployeeAgreementSignature()).toEqual({ ok: false, error: { code: 'not_found' } });
});

When('the employee signs the agreement', async ({ workforceScenario }) => {
  expect(await workforceScenario.signEmployeeAgreement(signatureName)).toMatchObject({
    ok: true, value: { status: 'signed' },
  });
});

Then('the agreement\'s signature status is available to the employee or an authorized administrator', async ({ workforceScenario }) => {
  expect(await workforceScenario.readOwnEmployeeAgreementSignature()).toMatchObject({
    ok: true,
    value: {
      agreementId: workforceScenario.employeeAgreementId,
      signerPrincipalId: workforceScenario.employeeAgreementSignerPrincipalId,
      signatureName,
      signedAt: expect.any(Date),
      status: 'signed',
    },
  });
  expect(await workforceScenario.readOwnEmployeeAgreementSignature('unlinked')).toEqual({ ok: false, error: { code: 'not_found' } });
});
