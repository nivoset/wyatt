import { expect } from '@playwright/test';
import type { WorkforceScenario } from '../../support/workforce-scenario';

export const declarationForReviewer = 'Declared dependent relationship; supporting start date is still being confirmed.';
export const evidenceFollowup = 'Provide the relationship start date to complete the declaration.';

export async function prepareAuthorizedBenefitDeduction(workforceScenario: WorkforceScenario) {
  await workforceScenario.prepareOwnEmployeeProfile();
  const offer = await workforceScenario.publishOwnEmployeeEnrollment(true, false, false);
  if (!offer.ok) throw new Error('Expected a benefit offer');
  workforceScenario.employeeEnrollmentId = offer.value;
  const election = await workforceScenario.submitOwnEmployeeEnrollmentElection('individual');
  if (!election.ok) throw new Error('Expected a recorded benefit election');
  workforceScenario.employeeElectionId = election.value.electionId;
  expect(await workforceScenario.authorizeBenefitDeduction(false)).toEqual({ ok: false, error: { code: 'forbidden' } });
  const instruction = await workforceScenario.authorizeBenefitDeduction();
  if (!instruction.ok) throw new Error('Expected an authorized benefit deduction');
  workforceScenario.benefitDeductionInstructionId = instruction.value;
}
