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

Given('a project requires specialist work', async ({ projectsScenario }) => {
  const actors = await projectsScenario.prepareAccounts();
  const { projects, workflow, administrator, approver, lead } = actors;
  const action = 'projects.plan.approve';
  const planId = randomUUID();
  const taskId = randomUUID();
  const approvalTime = new Date('2026-02-20T09:00:00Z');
  const projectLead: ExecutionContext = {
    ...lead,
    principal: {
      ...lead.principal,
      permissions: [...lead.principal.permissions, 'projects.task.read', 'procurement.request.create'],
    },
    now: approvalTime,
  };
  const group = await workflow.configureApprovalGroup(administrator, {
    name: 'External specialist capacity approvers',
    approverPrincipalIds: [approver.principal.id],
  });
  if (!group.ok) throw new Error('Expected a project plan approval group');
  expect(await workflow.configureApprovalPolicy(administrator, {
    action, expression: { allOf: [{ groupId: group.value.id, mode: 'oneOf' }] },
  })).toMatchObject({ ok: true });
  expect(await projects.submitProjectPlan(lead, {
    planId,
    outcome: 'Deliver the network verification',
    deliverables: ['Complete specialist network verification'],
    ownerPrincipalId: lead.principal.id,
    milestones: [{ name: 'Network verification complete', targetDate: projectTaskEndDate }],
    resourceNeeds: [projectTaskOwnerRole],
    costEstimate: { amountMinor: 100_000, currency: 'USD' },
    assumptions: [],
  })).toMatchObject({ ok: true });
  const requests = await workflow.listApprovalRequestsForSubject(approver, { action, subjectId: planId });
  if (!requests.ok || !requests.value[0]) throw new Error('Expected a project plan approval request');
  expect(await workflow.decideApprovalRequest({ ...approver, now: approvalTime }, {
    requestId: requests.value[0].id, decision: 'approved', reason: 'Specialist work and scope approved',
  })).toMatchObject({ ok: true });
  await projectsScenario.applyApprovalDecision(planId, approvalTime);
  expect(await projects.recordProjectTask(projectLead, {
    taskId,
    planId,
    title: 'Complete specialist network verification',
    ownerRole: projectTaskOwnerRole,
    estimatedEffortHours: 12,
    startDate: projectTaskStartDate,
    endDate: projectTaskEndDate,
    milestoneIndex: 0,
  })).toMatchObject({ ok: true });

  const item = `${projectTaskOwnerRole} capacity`;
  projectExternalCapacity.set(projectsScenario, {
    ...actors,
    projectLead,
    planId,
    taskId,
    item,
    purpose: `Project plan ${planId} requires ${item} for network verification`,
    requestedDeliveryDate: projectTaskStartDate,
  });
});


Given('no internal capacity is confirmed', async ({ projectsScenario }) => {
  const state = projectExternalCapacityFor(projectsScenario);
  expect(await state.projects.assignProjectTask(state.projectLead, {
    taskId: state.taskId, memberPrincipalId: state.approver.principal.id,
  })).toMatchObject({ ok: false, error: { code: 'conflict' } });
  expect(await state.projects.getProjectPlanTaskAssignments(state.projectLead, { planId: state.planId }))
    .toMatchObject({ ok: true, value: [] });
});


When('the project lead requests external capacity at {string}', async ({ projectsScenario }, workSite: string) => {
  const state = projectExternalCapacityFor(projectsScenario);
  state.workSite = workSite;
  state.request = await state.procurement.submitBusinessNeedRequest(state.projectLead, {
    item: state.item,
    quantity: 12,
    workSite,
    requestedDeliveryDate: state.requestedDeliveryDate,
    purpose: state.purpose,
    priorCommitmentMadeWithoutApproval: false,
  });
});


Then('the request is routed to the authorized procurement or workforce process', async ({ projectsScenario }) => {
  const state = projectExternalCapacityFor(projectsScenario);
  expect(state.request).toMatchObject({
    ok: true,
    value: {
      requesterPrincipalId: state.lead.principal.id,
      item: state.item,
      quantity: 12,
      workSite: state.workSite,
      requestedDeliveryDate: state.requestedDeliveryDate,
      purpose: state.purpose,
      status: 'pending_review',
    },
  });
  expect(state.projectLead.principal.permissions).toContain('procurement.request.create');
  if (!state.workSite) throw new Error('Expected an explicit work site for the request');
  const unauthorizedLead: ExecutionContext = {
    ...state.projectLead,
    principal: {
      ...state.projectLead.principal,
      permissions: state.projectLead.principal.permissions.filter(permission => permission !== 'procurement.request.create'),
    },
  };
  expect(await state.procurement.submitBusinessNeedRequest(unauthorizedLead, {
    item: state.item,
    quantity: 12,
    workSite: state.workSite,
    requestedDeliveryDate: state.requestedDeliveryDate,
    purpose: state.purpose,
    priorCommitmentMadeWithoutApproval: false,
  })).toMatchObject({ ok: false, error: { code: 'forbidden' } });
});


Then('the project does not represent an unapproved external commitment as assigned work', async ({ projectsScenario }) => {
  const state = projectExternalCapacityFor(projectsScenario);
  expect(state.request).toMatchObject({ ok: true, value: { commitmentStatus: 'none' } });
  expect(await state.projects.getProjectTask(state.projectLead, { taskId: state.taskId })).toMatchObject({
    ok: true, value: { taskId: state.taskId, assignedMemberPrincipalId: null },
  });
  expect(await state.projects.getProjectPlanTaskAssignments(state.projectLead, { planId: state.planId }))
    .toMatchObject({ ok: true, value: [] });
});


Given('a candidate has reviewed the vacancy, including its application privacy information', async ({}) => {
  // Step: Given a candidate has reviewed the vacancy, including its application privacy information
  // From: e2e/features/recruiting/candidate.feature:7:5
  throw new Error("Needs implementation");
});


When('the candidate submits an application with the requested role-related information', async ({}) => {
  // Step: When the candidate submits an application with the requested role-related information
  // From: e2e/features/recruiting/candidate.feature:8:5
  throw new Error("Needs implementation");
});


Then('the candidate receives confirmation of the application, followed by the next stated step', async ({}) => {
  // Step: Then the candidate receives confirmation of the application, followed by the next stated step
  // From: e2e/features/recruiting/candidate.feature:9:5
  throw new Error("Needs implementation");
});


Given('a candidate has submitted an application; the vacancy permits changes before its deadline', async ({}) => {
  // Step: Given a candidate has submitted an application; the vacancy permits changes before its deadline
  // From: e2e/features/recruiting/candidate.feature:14:5
  throw new Error("Needs implementation");
});


When('the candidate updates an application field', async ({}) => {
  // Step: When the candidate updates an application field
  // From: e2e/features/recruiting/candidate.feature:15:5
  throw new Error("Needs implementation");
});


Then('the candidate can see the updated information; the recruiter can review the current version', async ({}) => {
  // Step: Then the candidate can see the updated information; the recruiter can review the current version
  // From: e2e/features/recruiting/candidate.feature:16:5
  throw new Error("Needs implementation");
});



Given('a candidate is completing a selection stage before a conditional offer', async ({}) => {
  // Step: Given a candidate is completing a selection stage before a conditional offer
  // From: e2e/features/recruiting/candidate.feature:28:5
  throw new Error("Needs implementation");
});


When('the employer asks whether the candidate can perform a specific job function', async ({}) => {
  // Step: When the employer asks whether the candidate can perform a specific job function
  // From: e2e/features/recruiting/candidate.feature:29:5
  throw new Error("Needs implementation");
});


Then('the question does not require the candidate to disclose a disability or medical history', async ({}) => {
  // Step: Then the question does not require the candidate to disclose a disability or medical history
  // From: e2e/features/recruiting/candidate.feature:30:5
  throw new Error("Needs implementation");
});


Given('a candidate receives notice that an employment decision may rely on a consumer report', async ({}) => {
  // Step: Given a candidate receives notice that an employment decision may rely on a consumer report
  // From: e2e/features/recruiting/candidate.feature:35:5
  throw new Error("Needs implementation");
});


When('the candidate reviews the report, including its rights summary', async ({}) => {
  // Step: When the candidate reviews the report, including its rights summary
  // From: e2e/features/recruiting/candidate.feature:36:5
  throw new Error("Needs implementation");
});


Then('the candidate has an opportunity to dispute inaccurate or incomplete information before the final decision', async ({}) => {
  // Step: Then the candidate has an opportunity to dispute inaccurate or incomplete information before the final decision
  // From: e2e/features/recruiting/candidate.feature:37:5
  throw new Error("Needs implementation");
});


Given('a recruiter has recorded a final decision not to progress the application', async ({}) => {
  // Step: Given a recruiter has recorded a final decision not to progress the application
  // From: e2e/features/recruiting/candidate.feature:49:5
  throw new Error("Needs implementation");
});
