import { expect } from '@playwright/test';
import type { WorkforceScenario } from '../../support/workforce-scenario';

export const draftTerms = {
  proposedRole: 'Inventory coordinator',
  workLocation: 'South office',
  proposedTerms: 'Proposed schedule of 35 hours per week, with responsibilities listed in the role description.',
};
export const signatureName = 'Taylor Example';

export async function prepareRequestedEmployeeSignature(workforceScenario: WorkforceScenario, withDeadline = false) {
  await workforceScenario.prepareOwnEmployeeProfile();
  const { employeeProfileId } = workforceScenario;
  if (!employeeProfileId) throw new Error('Expected a linked employee profile');
  const responseDeadline = withDeadline ? workforceScenario.employeeAgreementResponseDeadline : undefined;
  const draft = await workforceScenario.recordEmployeeAgreementDraft({ employeeProfileId, ...draftTerms, responseDeadline });
  if (!draft.ok) throw new Error('Expected a recorded employee agreement draft');
  expect(await workforceScenario.recordEmployeeAgreementProgress({
    agreementId: draft.value, expectedRevision: 1, reviewStatus: 'reviewed',
  })).toMatchObject({ ok: true });
  expect(await workforceScenario.configureContractorAgreementApprovalPolicy('contracts.employee_agreement.send')).toMatchObject({ ok: true });
  expect(await workforceScenario.approveEmployeeAgreementVersion()).toMatchObject({ ok: true, value: { requestDecision: 'approved' } });
  expect(await workforceScenario.sendApprovedEmployeeAgreement()).toMatchObject({ ok: true, value: { signatureStatus: 'awaiting_signature' } });
  expect(await workforceScenario.readOwnEmployeeAgreementTerms()).toMatchObject({
    ok: true, value: { agreementId: draft.value, proposedTerms: draftTerms.proposedTerms },
  });
}
