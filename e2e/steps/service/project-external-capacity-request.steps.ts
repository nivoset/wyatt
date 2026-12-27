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
