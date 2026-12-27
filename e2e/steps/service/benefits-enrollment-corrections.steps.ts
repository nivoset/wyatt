import { randomUUID } from 'node:crypto';
import { expect } from '@playwright/test';
import { Given, When, Then } from '../../support/fixtures';
import type { WorkforceScenario } from '../../support/workforce-scenario';

const missingElectionInformation = 'Provide the dependent relationship start date required by section 6.';

Given('an election is incomplete or conflicts with a stated plan rule', async ({ workforceScenario }) => {
  await workforceScenario.prepareOwnEmployeeProfile();
  workforceScenario.dependentEvidenceRequirement = 'Declare the dependent relationship and the relationship start date.';
  const published = await workforceScenario.publishOwnEmployeeEnrollment(true, false, true);
  if (!published.ok) throw new Error('Expected an enrollment that requires dependent evidence');
  workforceScenario.employeeEnrollmentId = published.value;
  const election = await workforceScenario.submitOwnEmployeeEnrollmentElection('dependent');
  if (!election.ok) throw new Error('Expected an election awaiting confirmation');
  workforceScenario.employeeElectionId = election.value.electionId;
  expect(await workforceScenario.readOwnEmployeeElectionCorrection()).toEqual({
    ok: true, value: { originalElection: election.value },
  });
});

When('the employee receives a request to correct it', async ({ workforceScenario }) => {
  const deadline = workforceScenario.enrollmentTerms.electionDeadline;
  expect(await workforceScenario.requestEmployeeElectionCorrection(missingElectionInformation, deadline, false)).toEqual({
    ok: false, error: { code: 'forbidden' },
  });
  expect(await workforceScenario.requestEmployeeElectionCorrection(missingElectionInformation, '2026-02-30')).toEqual({
    ok: false, error: { code: 'invalid_input' },
  });
  expect(await workforceScenario.requestEmployeeElectionCorrection(missingElectionInformation, deadline)).toEqual({
    ok: true, value: true,
  });
});

Then('the employee is told what information is missing, including any applicable deadline', async ({ workforceScenario }) => {
  expect(await workforceScenario.readOwnEmployeeElectionCorrection()).toMatchObject({
    ok: true, value: { correction: {
      status: 'correction_requested',
      requiredInformation: missingElectionInformation,
      responseDeadline: workforceScenario.enrollmentTerms.electionDeadline,
    } },
  });
  expect(await workforceScenario.readOwnEmployeeElectionCorrection(false)).toEqual({ ok: false, error: { code: 'not_found' } });
});

Then('the employee can distinguish the original submission from the correction status', async ({ workforceScenario }) => {
  const original = await workforceScenario.readOwnEmployeeEnrollmentElection();
  expect(original).toMatchObject({
    ok: true, value: { electionId: workforceScenario.employeeElectionId, optionCode: 'dependent', status: 'pending_confirmation' },
  });
  if (!original.ok) throw new Error('Expected the original election receipt');
  expect(await workforceScenario.requestEmployeeElectionCorrection('Replace the original notice')).toEqual({
    ok: false, error: { code: 'conflict' },
  });
  expect(await workforceScenario.readOwnEmployeeElectionCorrection()).toEqual({
    ok: true, value: {
      originalElection: original.value,
      correction: {
        status: 'correction_requested',
        requiredInformation: missingElectionInformation,
        responseDeadline: workforceScenario.enrollmentTerms.electionDeadline,
      },
    },
  });
});

Given('a U.S. employee participates in a retirement plan that permits a deferral change', async ({ workforceScenario }) => {
  await workforceScenario.prepareRetirementEnrollment();
  expect(await workforceScenario.submitOwnRetirementDeferralChange(500)).toEqual({ ok: false, error: { code: 'conflict' } });
  expect(await workforceScenario.registerRetirementDeferralTerms(false)).toEqual({ ok: false, error: { code: 'forbidden' } });
  expect(await workforceScenario.registerRetirementDeferralTerms()).toEqual({ ok: true, value: true });
});

When('the employee submits a permitted contribution change', async ({ workforceScenario }) => {
  expect(await workforceScenario.submitOwnRetirementDeferralChange(601)).toEqual({ ok: false, error: { code: 'conflict' } });
  expect(await workforceScenario.submitOwnRetirementDeferralChange(500, 'roth')).toEqual({ ok: false, error: { code: 'conflict' } });
  expect(await workforceScenario.submitOwnRetirementDeferralChange(500)).toMatchObject({ ok: true });
});

Then('the employee receives the recorded rate or amount with its effective payroll date', async ({ workforceScenario }) => {
  expect(await workforceScenario.readOwnRetirementDeferralChange()).toMatchObject({
    ok: true, value: {
      electionId: workforceScenario.employeeElectionId, status: 'recorded',
      rateBasisPoints: 500, effectivePayrollDate: workforceScenario.employeeElectionEffectiveOn,
    },
  });
  expect(await workforceScenario.readOwnRetirementDeferralChange(false)).toEqual({ ok: false, error: { code: 'not_found' } });
});

Then("Contribution types, limits, plus tax treatment follow current law under the plan's terms", async ({ workforceScenario }) => {
  expect(await workforceScenario.submitOwnRetirementDeferralChange(550)).toEqual({ ok: false, error: { code: 'conflict' } });
  expect(await workforceScenario.readOwnRetirementDeferralChange()).toEqual({
    ok: true, value: {
      electionId: workforceScenario.employeeElectionId, status: 'recorded', effectivePayrollDate: workforceScenario.employeeElectionEffectiveOn,
      rateBasisPoints: 500, maxRateBasisPoints: 600, taxTreatment: 'pre_tax', policyReference: workforceScenario.retirementDeferralPolicyReference,
    },
  });
});

Given('an employee is signed in to a benefits process', async ({ workforceScenario }) => {
  await workforceScenario.preparePrivateBenefitInformation();
});

When('the employee views benefit information', async ({ workforceScenario }) => {
  const own = await workforceScenario.readBenefitInformation();
  expect(own.enrollment).toMatchObject({ ok: true, value: { planName: workforceScenario.enrollmentTerms.planName } });
  expect(own.election).toMatchObject({ ok: true, value: { optionCode: 'dependent', enrollmentId: workforceScenario.employeeEnrollmentId } });
  expect(own.evidence).toEqual({
    ok: true,
    value: {
      evidenceId: expect.any(String), electionId: workforceScenario.employeeElectionId,
      status: 'pending', coverageStatus: 'unconfirmed',
    },
  });
});

Then('the employee can access only information authorized for that employee', async ({ workforceScenario }) => {
  const other = await workforceScenario.readBenefitInformation(true);
  expect(other.enrollment).toEqual({ ok: false, error: { code: 'not_found' } });
  expect(other.election).toEqual({ ok: false, error: { code: 'not_found' } });
});

Then('dependent evidence is not exposed to unrelated workers', async ({ workforceScenario }) => {
  const other = await workforceScenario.readBenefitInformation(true);
  expect(other.evidence).toEqual({ ok: false, error: { code: 'not_found' } });
  expect(other.reviewerEvidence).toEqual({ ok: false, error: { code: 'forbidden' } });
});

Given('payroll receives an authorized benefit deduction instruction with an effective date', async ({ workforceScenario }) => {
  await prepareAuthorizedBenefitDeduction(workforceScenario);
});

async function prepareAuthorizedBenefitDeduction(workforceScenario: WorkforceScenario) {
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

When('payroll applies the approved instruction to the applicable pay period', async ({ workforceScenario }) => {
  expect(await workforceScenario.applyBenefitDeduction(0, false)).toEqual({ ok: false, error: { code: 'forbidden' } });
  expect(await workforceScenario.applyBenefitDeduction(-1)).toMatchObject({ ok: true, value: { outcome: 'held' } });
  const applied = await workforceScenario.applyBenefitDeduction();
  expect(applied).toMatchObject({ ok: true, value: { outcome: 'applied' } });
  expect(await workforceScenario.applyBenefitDeduction()).toEqual(applied);
  expect(await workforceScenario.applyBenefitDeduction(1)).toEqual({ ok: false, error: { code: 'conflict' } });
});

Then('the payroll record shows the deduction amount for the pay period, or identifies a hold or exception if it cannot be applied', async ({ workforceScenario }) => {
  expect(await workforceScenario.readBenefitDeductionResult()).toMatchObject({
    ok: true, value: { ...workforceScenario.benefitDeductionPeriod(), outcome: 'applied', appliedAmountMinor: 1250, currency: 'USD' },
  });
  expect(await workforceScenario.readBenefitDeductionResult(-1)).toMatchObject({
    ok: true, value: { ...workforceScenario.benefitDeductionPeriod(-1), outcome: 'held', holdReason: 'instruction_not_effective' },
  });
});

Then('payroll can reconcile the election, instruction, result, plus any exception', async ({ workforceScenario }) => {
  const instruction = {
    electionId: workforceScenario.employeeElectionId, instructionId: workforceScenario.benefitDeductionInstructionId,
    amountMinor: 1250, currency: 'USD', effectiveOn: workforceScenario.employeeElectionEffectiveOn,
  };
  expect(await workforceScenario.readBenefitDeductionResult()).toEqual({
    ok: true, value: { ...instruction, ...workforceScenario.benefitDeductionPeriod(), outcome: 'applied', appliedAmountMinor: 1250 },
  });
  expect(await workforceScenario.readBenefitDeductionResult(-1)).toEqual({
    ok: true, value: { ...instruction, ...workforceScenario.benefitDeductionPeriod(-1), outcome: 'held', holdReason: 'instruction_not_effective' },
  });
  expect(await workforceScenario.readBenefitDeductionResult(0, false)).toEqual({ ok: false, error: { code: 'forbidden' } });
});

Given('a U.S. retirement plan receives employee salary deferrals through payroll', async ({ workforceScenario }) => {
  await workforceScenario.prepareRetirementEnrollment();
  expect(await workforceScenario.registerRetirementDeferralTerms()).toEqual({ ok: true, value: true });
  expect(await workforceScenario.submitOwnRetirementDeferralChange(500)).toMatchObject({ ok: true, value: { status: 'recorded' } });
});

When('payroll withholds an authorized deferral from compensation', async ({ workforceScenario }) => {
  expect(await workforceScenario.recordRetirementWithholding(false)).toEqual({ ok: false, error: { code: 'forbidden' } });
  const withholding = await workforceScenario.recordRetirementWithholding();
  if (!withholding.ok) throw new Error('Expected a withholding against the authorized deferral');
  workforceScenario.retirementWithholdingId = withholding.value;
  expect(await workforceScenario.recordRetirementWithholding()).toEqual({ ok: false, error: { code: 'conflict' } });
  expect(await workforceScenario.readRetirementContribution()).toMatchObject({
    ok: true, value: { status: 'pending_deposit', amountMinor: 12_500 },
  });
});

Then('the employer deposits the participant contribution as soon as it can reasonably be segregated under applicable rules', async ({ workforceScenario }) => {
  expect(await workforceScenario.recordRetirementDeposit(12_500, workforceScenario.retirementWithheldAt)).toEqual({
    ok: false, error: { code: 'conflict' },
  });
  expect(await workforceScenario.recordRetirementDeposit(12_499)).toEqual({ ok: false, error: { code: 'conflict' } });
  expect(await workforceScenario.recordRetirementDeposit()).toEqual({ ok: true, value: true });
  expect(await workforceScenario.recordRetirementDeposit()).toEqual({ ok: false, error: { code: 'conflict' } });
});

Then('the contribution record can be matched to the participant, including the payroll period', async ({ workforceScenario }) => {
  expect(await workforceScenario.readRetirementContribution(false)).toEqual({ ok: false, error: { code: 'forbidden' } });
  expect(await workforceScenario.readRetirementContribution()).toEqual({
    ok: true,
    value: {
      withholdingId: workforceScenario.retirementWithholdingId, electionId: workforceScenario.employeeElectionId,
      employeeProfileId: workforceScenario.employeeProfileId, effectivePayrollDate: workforceScenario.employeeElectionEffectiveOn,
      ...workforceScenario.retirementPayrollPeriod, payrollReference: 'PAY-DEFERRAL-001', amountMinor: 12_500, currency: 'USD',
      withheldAt: workforceScenario.retirementWithheldAt, segregationReadyAt: workforceScenario.retirementSegregationReadyAt,
      depositReference: 'DEPOSIT-001', depositedAt: workforceScenario.retirementSegregationReadyAt, status: 'deposited',
    },
  });
});

Given('a payroll deduction does not match the plan contribution record', async ({ workforceScenario }) => {
  await workforceScenario.prepareRetirementEnrollment();
  expect(await workforceScenario.registerRetirementDeferralTerms()).toEqual({ ok: true, value: true });
  expect(await workforceScenario.submitOwnRetirementDeferralChange(500)).toMatchObject({ ok: true });
  const withholding = await workforceScenario.recordRetirementWithholding();
  if (!withholding.ok) throw new Error('Expected a withholding to reconcile against the plan statement');
  workforceScenario.retirementWithholdingId = withholding.value;
});

When('payroll identifies the discrepancy during reconciliation', async ({ workforceScenario }) => {
  expect(await workforceScenario.openRetirementContributionDiscrepancy(12_500)).toEqual({ ok: false, error: { code: 'conflict' } });
  expect(await workforceScenario.openRetirementContributionDiscrepancy(11_500)).toEqual({ ok: true, value: true });
});

Then('the discrepancy is assigned for investigation, followed by correction', async ({ workforceScenario }) => {
  expect(await workforceScenario.readRetirementContributionDiscrepancy()).toEqual({
    ok: true, value: {
      withholdingId: workforceScenario.retirementWithholdingId,
      observedAmountMinor: 11_500, expectedAmountMinor: 12_500, observationReference: 'PLAN-STATEMENT-001',
      investigatorPrincipalId: workforceScenario.retirementInvestigatorId, status: 'investigation_pending',
    },
  });
  expect(await workforceScenario.confirmRetirementContributionCorrection()).toEqual({ ok: false, error: { code: 'conflict' } });
  expect(await workforceScenario.recordRetirementDeposit()).toEqual({ ok: true, value: true });
  expect(await workforceScenario.confirmRetirementContributionCorrection(false)).toEqual({ ok: false, error: { code: 'conflict' } });
});

Then('the employee is not told that a correction or tax treatment is complete until confirmed', async ({ workforceScenario }) => {
  const withholdingId = workforceScenario.retirementWithholdingId;
  expect(await workforceScenario.readOwnRetirementCorrection()).toEqual({
    ok: true, value: { withholdingId, status: 'investigation_pending' },
  });
  expect(await workforceScenario.readOwnRetirementCorrection(false)).toEqual({ ok: false, error: { code: 'not_found' } });
  expect(await workforceScenario.confirmRetirementContributionCorrection()).toEqual({ ok: true, value: true });
  expect(await workforceScenario.confirmRetirementContributionCorrection()).toEqual({ ok: false, error: { code: 'conflict' } });
  expect(await workforceScenario.readRetirementContributionDiscrepancy()).toMatchObject({
    ok: true, value: { status: 'correction_confirmed', confirmedDepositReference: 'DEPOSIT-001' },
  });
  expect(await workforceScenario.readOwnRetirementCorrection()).toEqual({
    ok: true, value: { withholdingId, status: 'correction_confirmed' },
  });
});
