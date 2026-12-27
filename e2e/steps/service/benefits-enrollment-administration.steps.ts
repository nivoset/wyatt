import { randomUUID } from 'node:crypto';
import { expect } from '@playwright/test';
import { Given, When, Then } from '../../support/fixtures';
import type { WorkforceScenario } from '../../support/workforce-scenario';
import { declarationForReviewer, evidenceFollowup, prepareAuthorizedBenefitDeduction } from './benefits-enrollment-step-helpers';

Given('an approved benefit election changes a payroll deduction or contribution instruction', async ({ workforceScenario }) => {
  await prepareAuthorizedBenefitDeduction(workforceScenario);
});

When('an authorized administrator reconciles the instruction with the applicable payroll period', async ({ workforceScenario }) => {
  expect(await workforceScenario.reconcileBenefitDeduction(null, { authorized: false })).toEqual({
    ok: false, error: { code: 'forbidden' },
  });
  expect(await workforceScenario.reconcileBenefitDeduction(null)).toMatchObject({
    ok: true, value: {
      instructionId: workforceScenario.benefitDeductionInstructionId,
      ...workforceScenario.benefitDeductionPeriod(),
      instruction: { electionId: workforceScenario.employeeElectionId, amountMinor: 1250, currency: 'USD' },
    },
  });
});

Then('mismatched, missing, or late items are identified for correction before or after processing, as applicable', async ({ workforceScenario }) => {
  expect(await workforceScenario.reconcileBenefitDeduction({ amountMinor: 1200, currency: 'USD' })).toMatchObject({
    ok: true, value: { issues: ['amount_or_currency_mismatch'], correctionStage: 'before_processing' },
  });
  expect(await workforceScenario.reconcileBenefitDeduction(null, { dayOffset: 1, processed: true })).toMatchObject({
    ok: true, value: { issues: ['missing'], correctionStage: 'after_processing' },
  });
  expect(await workforceScenario.reconcileBenefitDeduction({
    amountMinor: 1250, currency: 'USD', postedOn: workforceScenario.benefitDeductionPeriod(1).periodEnd,
  }, { dayOffset: 1 })).toMatchObject({
    ok: true, value: { issues: ['late'], correctionStage: 'after_processing' },
  });
});

Then('outsourcing alone does not shift applicable deposit duties or employer tax responsibilities', async ({ workforceScenario }) => {
  const observed = { amountMinor: 1250, currency: 'USD', postedOn: workforceScenario.benefitDeductionPeriod().periodEnd };
  expect(await workforceScenario.reconcileBenefitDeduction(observed)).toMatchObject({
    ok: true, value: { processor: 'provider', responsibleParty: 'employer', issues: [] },
  });
  expect(await workforceScenario.reconcileBenefitDeduction(observed, { processor: 'employer' })).toMatchObject({
    ok: true, value: { processor: 'employer', responsibleParty: 'employer', issues: [] },
  });
});

Given('an administrator lacks authority to amend the governing plan', async ({ workforceScenario }) => {
  await workforceScenario.prepareOwnEmployeeProfile();
  const published = await workforceScenario.publishOwnEmployeeEnrollment();
  if (!published.ok) throw new Error('Expected a published offer from the administrator');
  workforceScenario.employeeEnrollmentId = published.value;
});

When('the administrator attempts to change eligibility or coverage terms', async ({ workforceScenario }) => {
  workforceScenario.planAmendmentAttempt = await workforceScenario.publishAmendedEnrollmentTerms(false);
});

Then('the change is blocked or referred to the authorized plan decision-maker', async ({ workforceScenario }) => {
  expect(workforceScenario.planAmendmentAttempt).toEqual({ ok: false, error: { code: 'forbidden' } });
});

Then('the recorded plan terms remain unchanged', async ({ workforceScenario }) => {
  expect(await workforceScenario.readOwnEmployeeEnrollment()).toEqual({
    ok: true,
    value: { enrollmentId: workforceScenario.employeeEnrollmentId, ...workforceScenario.enrollmentTerms },
  });
  expect(await workforceScenario.publishAmendedEnrollmentTerms(true, randomUUID())).toEqual({
    ok: false, error: { code: 'not_found' },
  });
  const amendment = await workforceScenario.publishAmendedEnrollmentTerms(true);
  if (!amendment.ok) throw new Error('Expected an amended offer from an authorized plan administrator');
  expect(amendment.value).not.toBe(workforceScenario.employeeEnrollmentId);
  expect(await workforceScenario.readOwnEmployeeEnrollment('employee', amendment.value)).toMatchObject({
    ok: true, value: { planDocumentReference: 'Dental plan terms, revision 2026-B' },
  });
  expect(await workforceScenario.readOwnEmployeeEnrollment()).toEqual({
    ok: true,
    value: { enrollmentId: workforceScenario.employeeEnrollmentId, ...workforceScenario.enrollmentTerms },
  });
});

Given("a U.S. employee's work relationship ends, potentially affecting employer health coverage", async ({ workforceScenario }) => {
  await workforceScenario.prepareBenefitEligibilityReview();
});

When('an authorized administrator reviews the event under applicable plan rules for continuation coverage', async ({ workforceScenario }) => {
  const { confirmedCobraFacts: facts, confirmedCobraSchedule: confirmedSchedule } = workforceScenario;
  expect(await workforceScenario.reviewHealthContinuation({}, 'unauthorized')).toEqual({ ok: false, error: { code: 'forbidden' } });
  expect(await workforceScenario.reviewHealthContinuation({}, 'other_organization')).toEqual({ ok: false, error: { code: 'not_found' } });
  workforceScenario.healthContinuationReview = await workforceScenario.reviewHealthContinuation({ facts, confirmedSchedule });
});

Then('the responsible party is assigned required notices, followed by next steps', async ({ workforceScenario }) => {
  const { employerNoticeDueOn, electionNoticeDueOn } = workforceScenario.confirmedCobraSchedule;
  expect(workforceScenario.healthContinuationReview).toMatchObject({
    ok: true, value: {
      status: 'eligible', nextStep: 'await_election', notices: [
        { type: 'qualifying_event', responsibleParty: 'employer', dueOn: employerNoticeDueOn },
        { type: 'election', responsibleParty: 'plan_administrator', dueOn: electionNoticeDueOn },
      ],
    },
  });
});

Then('applicable law plus the facts determine COBRA eligibility, deadlines, plus coverage', async ({ workforceScenario }) => {
  const { confirmedCobraFacts: facts, confirmedCobraSchedule, enrollmentTerms } = workforceScenario;
  const { electionDueOn, coverageLossOn, potentialCoverageThrough } = confirmedCobraSchedule;
  const event = {
    employmentEndedOn: enrollmentTerms.opensOn,
    planDocumentReference: enrollmentTerms.planDocumentReference,
  };
  expect(workforceScenario.healthContinuationReview).toMatchObject({
    ok: true, value: { ...event, status: 'eligible', electionDueOn, coverageLossOn, potentialCoverageThrough },
  });
  expect(await workforceScenario.reviewHealthContinuation({})).toEqual({
    ok: true, value: { ...event, status: 'pending_facts' },
  });
  expect(await workforceScenario.reviewHealthContinuation({ facts })).toEqual({
    ok: true, value: { ...event, status: 'pending_schedule' },
  });
  expect(await workforceScenario.reviewHealthContinuation({ facts: { ...facts, losesCoverageBecauseOfEvent: false } })).toEqual({
    ok: true, value: { ...event, status: 'ineligible' },
  });
  expect(await workforceScenario.reviewHealthContinuation({
    facts, confirmedSchedule: { ...confirmedCobraSchedule, electionDueOn: '2000-01-01' },
  })).toEqual({ ok: false, error: { code: 'invalid_input' } });
});

Given('an administrator has a defined role in benefit administration', async ({ workforceScenario }) => {
  await workforceScenario.prepareDependentEnrollmentElection();
  const evidence = await workforceScenario.submitDependentEnrollmentEvidence(declarationForReviewer);
  if (!evidence.ok) throw new Error('Expected submitted dependent evidence');
  workforceScenario.dependentEvidenceUnderReviewId = evidence.value.evidenceId;
});

When('the administrator accesses a benefit record', async ({ workforceScenario }) => {
  const evidenceId = workforceScenario.dependentEvidenceUnderReviewId;
  if (!evidenceId) throw new Error('Expected submitted dependent evidence');
  expect(await workforceScenario.getDependentEvidenceProgress(evidenceId)).toEqual({
    ok: true, value: { evidenceId, status: 'pending' },
  });
});

Then('access is limited to information needed for that authorized role', async ({ workforceScenario }) => {
  const evidenceId = workforceScenario.dependentEvidenceUnderReviewId;
  if (!evidenceId) throw new Error('Expected submitted dependent evidence');
  expect(await workforceScenario.getDependentEvidenceForReview(evidenceId, 'progress')).toEqual({
    ok: false, error: { code: 'forbidden' },
  });
  expect(await workforceScenario.getDependentEvidenceProgress(evidenceId, 'review')).toEqual({
    ok: false, error: { code: 'forbidden' },
  });
  expect(await workforceScenario.getDependentEvidenceProgress(evidenceId, 'other_organization')).toEqual({
    ok: false, error: { code: 'not_found' },
  });
  expect(await workforceScenario.getDependentEvidenceForReview(evidenceId)).toMatchObject({
    ok: true, value: { declaration: declarationForReviewer },
  });
  expect(await workforceScenario.reviewDependentEvidence(evidenceId, 'needs_more_information', evidenceFollowup)).toEqual({
    ok: true, value: true,
  });
  expect(await workforceScenario.getDependentEvidenceProgress(evidenceId)).toEqual({
    ok: true, value: { evidenceId, status: 'needs_more_information' },
  });
});

Then('the employer does not treat every benefit record as automatically subject to HIPAA', async ({ workforceScenario }) => {
  expect(await workforceScenario.readOwnEmployeeEnrollment()).toEqual({
    ok: true,
    value: {
      enrollmentId: workforceScenario.employeeEnrollmentId,
      ...workforceScenario.enrollmentTerms,
      electionTerms: { effectiveOn: workforceScenario.employeeElectionEffectiveOn, confirmationRequired: false },
    },
  });
});

Given('benefits are offered to the employee under the applicable plan', async ({ workforceScenario }) => {
  await workforceScenario.prepareOwnEmployeeProfile();
  const offer = await workforceScenario.publishOwnEmployeeEnrollment();
  if (!offer.ok) throw new Error('Expected an enrollment offer for the employee');
  workforceScenario.employeeEnrollmentId = offer.value;
  expect(await workforceScenario.readOwnEnrollmentDeadlineNotice()).toEqual({ ok: false, error: { code: 'not_found' } });
});

When('the employee receives enrollment instructions', async ({ workforceScenario }) => {
  expect(await workforceScenario.issueOwnEnrollmentDeadlineNotice()).toEqual({ ok: true, value: true });
});

Then('the employee can identify the plan, enrollment deadline or contact for questions', async ({ workforceScenario }) => {
  expect(await workforceScenario.readOwnEnrollmentDeadlineNotice()).toMatchObject({
    ok: true,
    value: {
      enrollmentId: workforceScenario.employeeEnrollmentId,
      planRules: {
        planName: workforceScenario.enrollmentTerms.planName,
        electionDeadline: workforceScenario.enrollmentTerms.electionDeadline,
      },
      employerWorkflow: workforceScenario.enrollmentNoticeWorkflow,
    },
  });
  expect(await workforceScenario.readOwnEnrollmentDeadlineNotice(false)).toEqual({ ok: false, error: { code: 'not_found' } });
});
