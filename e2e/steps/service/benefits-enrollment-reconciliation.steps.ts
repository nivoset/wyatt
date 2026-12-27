import { randomUUID } from 'node:crypto';
import { expect } from '@playwright/test';
import { Given, When, Then } from '../../support/fixtures';
import type { WorkforceScenario } from '../../support/workforce-scenario';

Given('a deduction instruction is missing authorization or conflicts with its effective date', async ({ workforceScenario }) => {
  await prepareAuthorizedBenefitDeduction(workforceScenario);
  expect(await workforceScenario.readOwnBenefitDeductionHolds()).toEqual({ ok: true, value: [] });
});

When('payroll reviews the instruction for processing', async ({ workforceScenario }) => {
  expect(await workforceScenario.applyBenefitDeduction(-1)).toMatchObject({
    ok: true, value: { outcome: 'held', holdReason: 'instruction_not_effective' },
  });
});

Then('payroll holds the instruction, then asks the authorized owner to resolve the conflict', async ({ workforceScenario }) => {
  expect(await workforceScenario.readOwnBenefitDeductionHolds()).toEqual({
    ok: true, value: [{
      instructionId: workforceScenario.benefitDeductionInstructionId, electionId: workforceScenario.employeeElectionId,
      effectiveOn: workforceScenario.employeeElectionEffectiveOn, ownerPrincipalId: workforceScenario.benefitDeductionOwnerId,
      ...workforceScenario.benefitDeductionPeriod(-1),
      reason: 'instruction_not_effective', nextAction: 'review_effective_date',
    }],
  });
  expect(await workforceScenario.readOwnBenefitDeductionHolds('other')).toEqual({ ok: true, value: [] });
  expect(await workforceScenario.readOwnBenefitDeductionHolds('without_permission')).toEqual({ ok: false, error: { code: 'forbidden' } });
});

Then('payroll does not substitute an assumed deduction or contribution amount', async ({ workforceScenario }) => {
  const result = await workforceScenario.readBenefitDeductionResult(-1);
  expect(result).toEqual({
    ok: true, value: {
      instructionId: workforceScenario.benefitDeductionInstructionId, electionId: workforceScenario.employeeElectionId,
      amountMinor: 1250, currency: 'USD', effectiveOn: workforceScenario.employeeElectionEffectiveOn,
      ...workforceScenario.benefitDeductionPeriod(-1), outcome: 'held', holdReason: 'instruction_not_effective',
    },
  });
  expect(await workforceScenario.applyBenefitDeduction(-1)).toEqual(result);
  expect(await workforceScenario.readBenefitDeductionResult()).toEqual({ ok: false, error: { code: 'not_found' } });
  expect(await workforceScenario.applyBenefitDeduction()).toMatchObject({ ok: true, value: { outcome: 'applied', appliedAmountMinor: 1250 } });
  expect(await workforceScenario.readOwnBenefitDeductionHolds()).toEqual({ ok: true, value: [] });
  expect(await workforceScenario.readBenefitDeductionResult(-1)).toEqual(result);
});

Given('a worker record changes in a way that may affect plan eligibility', async ({ workforceScenario }) => {
  await workforceScenario.prepareBenefitEligibilityReview();
  expect(await workforceScenario.readBenefitEligibilityReview()).toEqual({ ok: false, error: { code: 'not_found' } });
});

When('an authorized administrator reviews the event against the governing plan', async ({ workforceScenario }) => {
  expect(await workforceScenario.recordBenefitEligibilityReview(false)).toEqual({ ok: false, error: { code: 'forbidden' } });
  expect(await workforceScenario.recordBenefitEligibilityReview(true, randomUUID())).toEqual({ ok: false, error: { code: 'conflict' } });
  expect(await workforceScenario.recordBenefitEligibilityReview()).toEqual({ ok: true, value: true });
});

Then('authorized users can see the eligibility result plus its effective date', async ({ workforceScenario }) => {
  expect(await workforceScenario.readBenefitEligibilityReview(false)).toEqual({ ok: false, error: { code: 'forbidden' } });
  expect(await workforceScenario.readBenefitEligibilityReview()).toEqual({
    ok: true,
    value: {
      enrollmentId: workforceScenario.employeeEnrollmentId, statusChangeId: workforceScenario.benefitEligibilityStatusChangeId,
      outcome: 'ineligible', effectiveOn: workforceScenario.enrollmentTerms.opensOn,
      rationale: workforceScenario.benefitEligibilityRationale, reviewedAt: expect.any(Date),
      planDocumentReference: workforceScenario.enrollmentTerms.planDocumentReference,
      coverageStatus: 'unconfirmed',
    },
  });
});

Then('the event does not establish coverage or override plan terms', async ({ workforceScenario }) => {
  expect(await workforceScenario.readOwnEmployeeEnrollment()).toEqual({
    ok: true, value: { enrollmentId: workforceScenario.employeeEnrollmentId, ...workforceScenario.enrollmentTerms },
  });
  expect(await workforceScenario.recordBenefitEligibilityReview()).toEqual({ ok: false, error: { code: 'conflict' } });
  expect(await workforceScenario.readBenefitEligibilityReview()).toMatchObject({
    ok: true, value: { outcome: 'ineligible', coverageStatus: 'unconfirmed' },
  });
});

Given('an employee has an enrollment event with a defined deadline', async ({ workforceScenario }) => {
  await workforceScenario.prepareOwnEmployeeProfile();
  workforceScenario.dependentEvidenceRequirement = 'Declare the dependent relationship under section 6.';
  const published = await workforceScenario.publishOwnEmployeeEnrollment();
  if (!published.ok) throw new Error('Expected a published enrollment offer');
  workforceScenario.employeeEnrollmentId = published.value;
  expect(await workforceScenario.readOwnEnrollmentDeadlineNotice()).toEqual({ ok: false, error: { code: 'not_found' } });
});

When('an authorized administrator issues enrollment information', async ({ workforceScenario }) => {
  expect(await workforceScenario.issueOwnEnrollmentDeadlineNotice(false)).toEqual({ ok: false, error: { code: 'forbidden' } });
  expect(await workforceScenario.issueOwnEnrollmentDeadlineNotice()).toEqual({ ok: true, value: true });
  expect(await workforceScenario.issueOwnEnrollmentDeadlineNotice()).toEqual({ ok: false, error: { code: 'conflict' } });
});

Then('the notice states the choices, deadline, required evidence, plus contact path', async ({ workforceScenario }) => {
  expect(await workforceScenario.readOwnEnrollmentDeadlineNotice()).toMatchObject({
    ok: true,
    value: {
      planRules: { electionDeadline: workforceScenario.enrollmentTerms.electionDeadline, options: workforceScenario.enrollmentTerms.options },
      employerWorkflow: { contactPath: workforceScenario.enrollmentNoticeWorkflow.contactPath },
    },
  });
  expect(await workforceScenario.readOwnEnrollmentDeadlineNotice(false)).toEqual({ ok: false, error: { code: 'not_found' } });
});

Then('it distinguishes plan rules from employer workflow instructions', async ({ workforceScenario }) => {
  expect(await workforceScenario.readOwnEnrollmentDeadlineNotice()).toEqual({
    ok: true,
    value: {
      enrollmentId: workforceScenario.employeeEnrollmentId,
      planRules: workforceScenario.enrollmentTerms,
      employerWorkflow: workforceScenario.enrollmentNoticeWorkflow,
      issuedAt: expect.any(Date),
    },
  });
});

const declarationForReviewer = 'Declared dependent relationship; supporting start date is still being confirmed.';
const evidenceFollowup = 'Provide the relationship start date to complete the declaration.';

Given('a dependent coverage election requires plan eligibility evidence', async ({ workforceScenario }) => {
  await workforceScenario.prepareDependentEnrollmentElection();
  const evidence = await workforceScenario.submitDependentEnrollmentEvidence(declarationForReviewer);
  if (!evidence.ok) throw new Error('Expected evidence to assess');
  workforceScenario.dependentEvidenceUnderReviewId = evidence.value.evidenceId;
});

When('an authorized reviewer assesses the submitted evidence', async ({ workforceScenario }) => {
  const evidenceId = workforceScenario.dependentEvidenceUnderReviewId;
  if (!evidenceId) throw new Error('Expected evidence to assess');
  expect(await workforceScenario.getDependentEvidenceForReview(evidenceId)).toEqual({
    ok: true, value: {
      evidenceId, electionId: workforceScenario.employeeElectionId,
      declaration: declarationForReviewer, requirement: workforceScenario.dependentEvidenceRequirement,
    },
  });
});

Then('the reviewer records a decision or a specific request for more information', async ({ workforceScenario }) => {
  const evidenceId = workforceScenario.dependentEvidenceUnderReviewId;
  if (!evidenceId) throw new Error('Expected evidence to assess');
  expect(await workforceScenario.reviewDependentEvidence(evidenceId, 'needs_more_information', evidenceFollowup, false)).toEqual({
    ok: false, error: { code: 'forbidden' },
  });
  expect(await workforceScenario.reviewDependentEvidence(evidenceId, 'needs_more_information', ' ')).toEqual({
    ok: false, error: { code: 'invalid_input' },
  });
  expect(await workforceScenario.reviewDependentEvidence(evidenceId, 'needs_more_information', evidenceFollowup)).toEqual({ ok: true, value: true });
  expect(await workforceScenario.reviewDependentEvidence(evidenceId, 'accepted', 'Repeated review')).toEqual({
    ok: false, error: { code: 'conflict' },
  });
  expect(await workforceScenario.readOwnDependentEvidence(evidenceId)).toEqual({
    ok: true, value: {
      evidenceId, electionId: workforceScenario.employeeElectionId, status: 'needs_more_information',
      reviewReason: evidenceFollowup, coverageStatus: 'unconfirmed',
    },
  });
});

Then('only authorized reviewers can access the evidence', async ({ workforceScenario }) => {
  const evidenceId = workforceScenario.dependentEvidenceUnderReviewId;
  if (!evidenceId) throw new Error('Expected evidence to assess');
  expect(await workforceScenario.getDependentEvidenceForReview(evidenceId, false)).toEqual({ ok: false, error: { code: 'forbidden' } });
  expect(await workforceScenario.getDependentEvidenceForReview(evidenceId, true, false)).toEqual({ ok: false, error: { code: 'not_found' } });
});

const electionDisputeExplanation = 'My signed enrollment form selected the waiver option.';
const electionDisputeDecisionReason = 'The signed form supports the waiver option in the published plan.';

Given('an employee disputes a recorded election or effective date', async ({ workforceScenario }) => {
  await workforceScenario.prepareOwnEmployeeProfile();
  const offer = await workforceScenario.publishOwnEmployeeEnrollment(true, false, false);
  if (!offer.ok) throw new Error('Expected a benefit enrollment offer');
  workforceScenario.employeeEnrollmentId = offer.value;
  const election = await workforceScenario.submitOwnEmployeeEnrollmentElection('individual');
  if (!election.ok) throw new Error('Expected a recorded benefit election');
  workforceScenario.employeeElectionId = election.value.electionId;
  expect(await workforceScenario.submitBenefitElectionDispute(electionDisputeExplanation, false)).toEqual({
    ok: false, error: { code: 'conflict' },
  });
  expect(await workforceScenario.submitBenefitElectionDispute(electionDisputeExplanation)).toEqual({ ok: true, value: true });
});

When('an authorized administrator reviews the submission against the plan terms', async ({ workforceScenario }) => {
  expect(await workforceScenario.readBenefitElectionDispute('unrelated')).toEqual({ ok: false, error: { code: 'not_found' } });
  expect(await workforceScenario.readBenefitElectionDispute()).toEqual({
    ok: true, value: {
      electionId: workforceScenario.employeeElectionId, explanation: electionDisputeExplanation,
      planDocumentReference: workforceScenario.enrollmentTerms.planDocumentReference,
      original: { optionCode: 'individual', effectiveOn: workforceScenario.employeeElectionEffectiveOn, submittedAt: expect.any(Date) },
    },
  });
});

Then('the administrator records the correction, or explains the decision with its next review path', async ({ workforceScenario }) => {
  const correction = { outcome: 'corrected', correctedOptionCode: 'waive' } as const;
  expect(await workforceScenario.decideBenefitElectionDispute(correction, electionDisputeDecisionReason, false)).toEqual({
    ok: false, error: { code: 'forbidden' },
  });
  expect(await workforceScenario.decideBenefitElectionDispute({
    outcome: 'corrected', correctedOptionCode: 'unlisted',
  }, electionDisputeDecisionReason)).toEqual({ ok: false, error: { code: 'conflict' } });
  expect(await workforceScenario.decideBenefitElectionDispute(correction, electionDisputeDecisionReason)).toEqual({ ok: true, value: true });
});

Then('authorized reviewers can access the prior record, including correction history', async ({ workforceScenario }) => {
  expect(await workforceScenario.decideBenefitElectionDispute({
    outcome: 'upheld', nextReviewPath: 'Contact the plan administrator',
  }, 'Attempt to replace the correction')).toEqual({ ok: false, error: { code: 'conflict' } });
  const record = await workforceScenario.readBenefitElectionDispute();
  expect(record).toEqual({
    ok: true,
    value: {
      electionId: workforceScenario.employeeElectionId, explanation: electionDisputeExplanation,
      planDocumentReference: workforceScenario.enrollmentTerms.planDocumentReference,
      original: { optionCode: 'individual', effectiveOn: workforceScenario.employeeElectionEffectiveOn, submittedAt: expect.any(Date) },
      decision: { outcome: 'corrected', correctedOptionCode: 'waive', reason: electionDisputeDecisionReason, decidedAt: expect.any(Date) },
    },
  });
  expect(await workforceScenario.readBenefitElectionDispute('employee')).toEqual(record);
  expect(await workforceScenario.readOwnEmployeeEnrollmentElection()).toMatchObject({
    ok: true, value: { optionCode: 'individual', effectiveOn: workforceScenario.employeeElectionEffectiveOn },
  });
});
