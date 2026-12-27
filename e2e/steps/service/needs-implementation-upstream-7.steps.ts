import { randomUUID } from 'node:crypto';
import { expect } from '@playwright/test';
import type { ExecutionContext } from '@wyatt/kernel';
import type { ProjectsScenario } from '../../support/projects-scenario';
import { Given, When, Then } from '../../support/fixtures';

const incompleteAcceptance = new WeakMap<ProjectsScenario, {
  projects: Awaited<ReturnType<ProjectsScenario['prepareAccounts']>>['projects'];
  planId: string;
  customer: ExecutionContext;
  lead: ExecutionContext;
  decisionTime: Date;
}>();
const unmetCriterion = 'The delivered guide does not include the required escalation contacts';
const onboardingUnmetCriterion = 'The onboarding checklist does not include the required escalation contacts';

function incompleteAcceptanceFor(scenario: ProjectsScenario) {
  const state = incompleteAcceptance.get(scenario);
  if (!state) throw new Error('Expected a delivered project result with an unmet criterion');
  return state;
}

When('the candidate is notified of the outcome', async ({}) => {
  // Step: When the candidate is notified of the outcome
  // From: e2e/features/recruiting/candidate.feature:50:5
  throw new Error("Needs implementation");
});


Then('the candidate receives the decision, together with any stated route for questions or feedback', async ({}) => {
  // Step: Then the candidate receives the decision, together with any stated route for questions or feedback
  // From: e2e/features/recruiting/candidate.feature:51:5
  throw new Error("Needs implementation");
});


Given('a team has a documented skills or capacity gap', async ({ recruitingScenario }) => {
  await recruitingScenario.prepareRequisitionRequest();
});


When('a hiring manager requests a role with a documented business need, duties, location', async ({ recruitingScenario }) => {
  await recruitingScenario.requestRequisition();
});


Then('the hiring manager can see that the requisition is awaiting review', async ({ recruitingScenario }) => {
  const request = await recruitingScenario.getRequisitionRequestAsHiringManager();
  expect(request).toMatchObject({
    ok: true,
    value: {
      ...recruitingScenario.requisitionRequestNeed,
      status: 'awaiting_review',
    },
  });
});


Given('a recruiter has shared applications for a vacancy with approved selection criteria', async ({ recruitingScenario }) => {
  await recruitingScenario.prepareHiringManagerRecommendation();
});


When('a hiring manager submits a shortlist recommendation', async ({ recruitingScenario }) => {
  await recruitingScenario.recordManagerShortlistRecommendation();
});


Then('the recruiter can see the recommendation with its job-related evidence', async ({ recruitingScenario }) => {
  const recommendation = await recruitingScenario.getManagerShortlistRecommendationAsRecruiter();
  expect(recommendation?.ok).toBe(true);
  if (!recommendation?.ok) return;
  expect(recommendation.value.decision).toBe('shortlisted');
  expect(recommendation.value.reason).toBe('The recorded evidence supports the job-related criteria.');
  expect(recommendation.value.evidence).toEqual([
    { criterion: 'Employee relations experience', evidence: 'Led employee relations case reviews.' },
    { criterion: 'HR operations leadership', evidence: 'Managed HR operations service delivery.' },
  ]);
});



Given('a selected candidate is moving to the hiring process', async ({}) => {
  // Step: Given a selected candidate is moving to the hiring process
  // From: e2e/features/recruiting/hiring-manager.feature:28:5
  throw new Error("Needs implementation");
});


When('a hiring manager receives the approved handoff', async ({}) => {
  // Step: When a hiring manager receives the approved handoff
  // From: e2e/features/recruiting/hiring-manager.feature:29:5
  throw new Error("Needs implementation");
});


Then('the handoff contains only information needed to prepare for hiring; unrelated candidate records are omitted', async ({}) => {
  // Step: Then the handoff contains only information needed to prepare for hiring; unrelated candidate records are omitted
  // From: e2e/features/recruiting/hiring-manager.feature:30:5
  throw new Error("Needs implementation");
});


Given('a recruiter is considering rejecting a candidate based wholly or partly on a consumer report from a consumer reporting agency', async ({}) => {
  // Step: Given a recruiter is considering rejecting a candidate based wholly or partly on a consumer report from a consumer reporting agency
  // From: e2e/features/recruiting/recruiter.feature:44:5
  throw new Error("Needs implementation");
});


Given('the applicable pre-adverse notice and response requirements have been established', async ({}) => {
  // Step: And the applicable pre-adverse notice and response requirements have been established
  // From: e2e/features/recruiting/recruiter.feature:45:5
  throw new Error("Needs implementation");
});


When('the recruiter starts the adverse-action process', async ({}) => {
  // Step: When the recruiter starts the adverse-action process
  // From: e2e/features/recruiting/recruiter.feature:46:5
  throw new Error("Needs implementation");
});


Then('the candidate receives a copy of the report relied on and the prescribed summary of rights', async ({}) => {
  // Step: Then the candidate receives a copy of the report relied on and the prescribed summary of rights
  // From: e2e/features/recruiting/recruiter.feature:47:5
  throw new Error("Needs implementation");
});


Then('the candidate is told how to respond before a final decision', async ({}) => {
  // Step: And the candidate is told how to respond before a final decision
  // From: e2e/features/recruiting/recruiter.feature:48:5
  throw new Error("Needs implementation");
});


Then('the application remains pending while the required response and review steps are incomplete', async ({}) => {
  // Step: And the application remains pending while the required response and review steps are incomplete
  // From: e2e/features/recruiting/recruiter.feature:49:5
  throw new Error("Needs implementation");
});


Given('an authorized decision-maker has recorded a final decision not to select a candidate', async ({}) => {
  // Step: Given an authorized decision-maker has recorded a final decision not to select a candidate
  // From: e2e/features/recruiting/recruiter.feature:63:5
  throw new Error("Needs implementation");
});


Given('the decision includes a job-related reason and supporting evidence', async ({}) => {
  // Step: And the decision includes a job-related reason and supporting evidence
  // From: e2e/features/recruiting/recruiter.feature:64:5
  throw new Error("Needs implementation");
});


Given('all required pre-decision notices, response periods and reviews are complete', async ({}) => {
  // Step: And all required pre-decision notices, response periods and reviews are complete
  // From: e2e/features/recruiting/recruiter.feature:65:5
  throw new Error("Needs implementation");
});


When('a recruiter closes the application', async ({}) => {
  // Step: When a recruiter closes the application
  // From: e2e/features/recruiting/recruiter.feature:66:5
  throw new Error("Needs implementation");
});


Then('the application is recorded as unsuccessful', async ({}) => {
  // Step: Then the application is recorded as unsuccessful
  // From: e2e/features/recruiting/recruiter.feature:67:5
  throw new Error("Needs implementation");
});


Then('authorized hiring staff can see the decision reason, decision-maker and decision date', async ({}) => {
  // Step: And authorized hiring staff can see the decision reason, decision-maker and decision date
  // From: e2e/features/recruiting/recruiter.feature:68:5
  throw new Error("Needs implementation");
});


Then('those staff can see the candidate notice status separately from the decision', async ({}) => {
  // Step: And those staff can see the candidate notice status separately from the decision
  // From: e2e/features/recruiting/recruiter.feature:69:5
  throw new Error("Needs implementation");
});


Then('any outstanding required final notice remains visible as an obligation', async ({}) => {
  // Step: And any outstanding required final notice remains visible as an obligation
  // From: e2e/features/recruiting/recruiter.feature:70:5
  throw new Error("Needs implementation");
});
