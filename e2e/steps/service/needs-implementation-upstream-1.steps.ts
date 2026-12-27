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

Given('a customer finds a required acceptance criterion unmet in a delivered project result', async ({ projectsScenario }) => {
  const actors = await projectsScenario.prepareAccounts();
  const { workflow, projects, administrator, approver, lead } = actors;
  const action = 'projects.plan.approve';
  const group = await workflow.configureApprovalGroup(administrator, {
    name: 'Incomplete acceptance approvers', approverPrincipalIds: [approver.principal.id],
  });
  if (!group.ok) throw new Error('Expected a project plan approval group');
  expect(await workflow.configureApprovalPolicy(administrator, {
    action, expression: { allOf: [{ groupId: group.value.id, mode: 'oneOf' }] },
  })).toMatchObject({ ok: true });
  const planId = randomUUID();
  expect(await projects.submitProjectPlan(lead, {
    outcome: 'Deliver the customer support guide and onboarding checklist',
    deliverables: ['Customer support escalation guide', 'Customer support onboarding checklist'],
    milestones: [{ name: 'Guide and checklist delivered', targetDate: '2026-02-10' }],
    resourceNeeds: ['Two support specialists'],
    assumptions: ['Workspace access is already available'],
    planId,
    ownerPrincipalId: lead.principal.id,
    costEstimate: { amountMinor: 100_000, currency: 'USD' },
  })).toMatchObject({ ok: true });
  const requests = await workflow.listApprovalRequestsForSubject(approver, { action, subjectId: planId });
  if (!requests.ok || !requests.value[0]) throw new Error('Expected a project plan approval request');
  const approvalTime = new Date('2026-02-20T09:00:00Z');
  expect(await workflow.decideApprovalRequest({ ...approver, now: approvalTime }, {
    requestId: requests.value[0].id, decision: 'approved', reason: 'Plan approved',
  })).toMatchObject({ ok: true });
  await projectsScenario.applyApprovalDecision(planId, approvalTime);
  const customer: ExecutionContext = {
    ...actors.lead,
    principal: {
      ...actors.lead.principal,
      id: randomUUID(),
      permissions: ['projects.deliverable.accept'],
    },
  };
  const decisionTime = new Date('2026-02-21T10:00:00Z');
  incompleteAcceptance.set(projectsScenario, {
    decisionTime,
    projects, planId, customer, lead,
  });
});


When('the customer records the acceptance decision', async ({ projectsScenario }) => {
  const { projects, planId, customer, decisionTime } = incompleteAcceptanceFor(projectsScenario);
  expect(await projects.recordIncompleteProjectDeliverableAcceptance(
    { ...customer, now: decisionTime },
    { planId, deliverableIndex: 0, unmetCriterion },
  )).toMatchObject({ ok: true });
});


Then('the unmet criterion plus decision are visible to the project lead', async ({ projectsScenario }) => {
  const { projects, planId, lead, customer, decisionTime } = incompleteAcceptanceFor(projectsScenario);
  expect(await projects.getProjectDeliverableAcceptanceReview({ ...lead, now: decisionTime }, { planId, deliverableIndex: 0 }))
    .toMatchObject({
      ok: true,
      value: {
        decision: 'incomplete',
        unmetCriterion,
        actorPrincipalId: customer.principal.id,
        decidedAt: decisionTime,
      },
    });
});


Then('the deliverable remains pending acceptance until an authorized resolution is recorded', async ({ projectsScenario }) => {
  const { projects, planId, lead, customer, decisionTime } = incompleteAcceptanceFor(projectsScenario);
  expect(await projects.getProjectCloseout({ ...lead, now: decisionTime }, { planId }))
    .toMatchObject({
      ok: true,
      value: { status: 'open', missingDeliverableIndexes: [0, 1] },
    });

  const authorizedCustomer: ExecutionContext = {
    ...lead,
    principal: {
      ...lead.principal,
      id: randomUUID(),
      permissions: ['projects.deliverable.accept'],
    },
  };
  expect(await projects.acceptProjectDeliverable({ ...authorizedCustomer, now: decisionTime }, {
    planId, deliverableIndex: 0, evidence: 'Required escalation contacts were added and verified',
  })).toMatchObject({ ok: true, value: true });
  expect(await projects.getProjectCloseout({ ...lead, now: decisionTime }, { planId }))
    .toMatchObject({
      ok: true,
      value: { status: 'open', missingDeliverableIndexes: [1] },
    });

  const positiveAcceptanceTime = new Date(decisionTime.getTime() + 1_000);
  expect(await projects.acceptProjectDeliverable(
    { ...authorizedCustomer, now: positiveAcceptanceTime },
    { planId, deliverableIndex: 1, evidence: 'The onboarding checklist was delivered' },
  )).toMatchObject({ ok: true, value: true });
  expect(await projects.recordIncompleteProjectDeliverableAcceptance(
    { ...customer, now: decisionTime },
    { planId, deliverableIndex: 1, unmetCriterion: onboardingUnmetCriterion },
  )).toMatchObject({ ok: false, error: { code: 'conflict' } });
  expect(await projects.getProjectCloseout({ ...lead, now: positiveAcceptanceTime }, { planId }))
    .toMatchObject({
      ok: true,
      value: { status: 'open', missingDeliverableIndexes: [] },
    });
});

Given('I have a Wyatt account with a verified contact email address', async ({}) => {
  // Step: Given I have a Wyatt account with a verified contact email address
  // From: e2e/features/organizations/organization-creation.feature:7:5
  throw new Error("Needs implementation");
});


Given('I do not yet belong to a Wyatt organization', async ({}) => {
  // Step: And I do not yet belong to a Wyatt organization
  // From: e2e/features/organizations/organization-creation.feature:8:5
  throw new Error("Needs implementation");
});


Given('I have chosen to create an organization', async ({}) => {
  // Step: And I have chosen to create an organization
  // From: e2e/features/organizations/organization-creation.feature:9:5
  throw new Error("Needs implementation");
});


When('I select {string} as the organization type', async ({}, arg: string) => {
  // Step: When I select "For-profit business" as the organization type
  // From: e2e/features/organizations/organization-creation.feature:13:5
  throw new Error("Needs implementation");
});


Then('the form asks for the organization name and primary operating jurisdiction', async ({}) => {
  // Step: Then the form asks for the organization name and primary operating jurisdiction
  // From: e2e/features/organizations/organization-creation.feature:14:5
  throw new Error("Needs implementation");
});


Then('Wyatt explains that the workspace is distinct from a registered legal entity', async ({}) => {
  // Step: And Wyatt explains that the workspace is distinct from a registered legal entity
  // From: e2e/features/organizations/organization-creation.feature:15:5
  throw new Error("Needs implementation");
});


Then('the form lets me optionally identify the business structure as sole proprietorship, partnership, LLC, corporation, cooperative, or other', async ({}) => {
  // Step: And the form lets me optionally identify the business structure as sole proprietorship, partnership, LLC, corporation, cooperative, or other
  // From: e2e/features/organizations/organization-creation.feature:16:5
  throw new Error("Needs implementation");
});


Then('Wyatt explains that this selection does not register or verify the legal business', async ({}) => {
  // Step: And Wyatt explains that this selection does not register or verify the legal business
  // From: e2e/features/organizations/organization-creation.feature:17:5
  throw new Error("Needs implementation");
});


Then('Wyatt does not require an EIN or formation documents just to create a workspace', async ({}) => {
  // Step: And Wyatt does not require an EIN or formation documents just to create a workspace
  // From: e2e/features/organizations/organization-creation.feature:18:5
  throw new Error("Needs implementation");
});


When('I submit the required workspace details', async ({}) => {
  // Step: When I submit the required workspace details
  // From: e2e/features/organizations/organization-creation.feature:19:5
  throw new Error("Needs implementation");
});


Then('Wyatt creates the organization workspace', async ({}) => {
  // Step: Then Wyatt creates the organization workspace
  // From: e2e/features/organizations/organization-creation.feature:20:5
  throw new Error("Needs implementation");
});


Then('I become its initial administrator', async ({}) => {
  // Step: And I become its initial administrator
  // From: e2e/features/organizations/organization-creation.feature:21:5
  throw new Error("Needs implementation");
});


Then('the form lets me optionally identify its organizational form and tax-exemption status', async ({}) => {
  // Step: And the form lets me optionally identify its organizational form and tax-exemption status
  // From: e2e/features/organizations/organization-creation.feature:27:5
  throw new Error("Needs implementation");
});


Then('Wyatt explains that nonprofit organization and federal tax-exempt status are separate', async ({}) => {
  // Step: And Wyatt explains that nonprofit organization and federal tax-exempt status are separate
  // From: e2e/features/organizations/organization-creation.feature:28:5
  throw new Error("Needs implementation");
});


Then('Wyatt does not require an IRS determination letter just to create a workspace', async ({}) => {
  // Step: And Wyatt does not require an IRS determination letter just to create a workspace
  // From: e2e/features/organizations/organization-creation.feature:29:5
  throw new Error("Needs implementation");
});


Then('it lets me optionally provide an agency or department name', async ({}) => {
  // Step: And it lets me optionally provide an agency or department name
  // From: e2e/features/organizations/organization-creation.feature:38:5
  throw new Error("Needs implementation");
});
