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

Then('a cancellation results in a prompt refund under the applicable rule', async ({}) => {
  // Step: And a cancellation results in a prompt refund under the applicable rule
  // From: e2e/features/product-sales-customer-delivery/sales.feature:35:5
  throw new Error("Needs implementation");
});





const projectTaskAssignments = new WeakMap<ProjectsScenario, Awaited<ReturnType<ProjectsScenario['prepareAccounts']>> & {
  planId: string;
  unrelatedPlanId: string;
  taskId: string;
  memberPrincipalId: ExecutionContext['principal']['id'];
  ownerRole: string;
  startDate: string;
  endDate: string;
}>();

const projectTaskOwnerRole = 'support specialist';
const projectTaskStartDate = '2026-03-02';
const projectTaskEndDate = '2026-03-03';

function projectTaskAssignmentFor(scenario: ProjectsScenario) {
  const state = projectTaskAssignments.get(scenario);
  if (!state) throw new Error('Expected an approved project plan and task assignment');
  return state;
}


Given('a project task has an owner role, effort estimate', async ({ projectsScenario }) => {
  const actors = await projectsScenario.prepareAccounts();
  const { projects, workflow, administrator, approver, lead } = actors;
  const action = 'projects.plan.approve';
  const group = await workflow.configureApprovalGroup(administrator, {
    name: 'Project task assignment approvers', approverPrincipalIds: [approver.principal.id],
  });
  if (!group.ok) throw new Error('Expected a project plan approval group');
  expect(await workflow.configureApprovalPolicy(administrator, {
    action, expression: { allOf: [{ groupId: group.value.id, mode: 'oneOf' }] },
  })).toMatchObject({ ok: true });
  const approvePlan = async (planId: string) => {
    expect(await projects.submitProjectPlan(lead, {
      outcome: 'Deliver the customer support guide',
      deliverables: ['Customer support escalation guide'],
      milestones: [{ name: 'Guide delivered', targetDate: '2026-03-10' }],
      resourceNeeds: [projectTaskOwnerRole],
      assumptions: ['Workspace access is available'],
      planId,
      ownerPrincipalId: lead.principal.id,
      costEstimate: { amountMinor: 100_000, currency: 'USD' },
    })).toMatchObject({ ok: true });
    const requests = await workflow.listApprovalRequestsForSubject(approver, { action, subjectId: planId });
    if (!requests.ok || !requests.value[0]) throw new Error('Expected a project plan approval request');
    const approvalTime = new Date('2026-02-20T09:00:00Z');
    expect(await workflow.decideApprovalRequest({ ...approver, now: approvalTime }, {
      requestId: requests.value[0].id, decision: 'approved', reason: 'Scope and capacity confirmed',
    })).toMatchObject({ ok: true });
    await projectsScenario.applyApprovalDecision(planId, approvalTime);
  };
  const planId = randomUUID();
  await approvePlan(planId);
  const approvedLead = { ...lead, now: new Date('2026-02-20T09:00:00Z') };
  const taskId = randomUUID();
  const memberPrincipalId = 'member:opaque-principal' as ExecutionContext['principal']['id'];
  const task = {
    taskId, planId, title: 'Prepare the customer support guide',
    ownerRole: projectTaskOwnerRole, estimatedEffortHours: 12,
    startDate: projectTaskStartDate, endDate: projectTaskEndDate,
  };
  expect(await projects.recordProjectTask(approvedLead, task)).toMatchObject({ ok: true });
  expect(await projects.recordProjectTask(approvedLead, task)).toMatchObject({ ok: true });
  expect(await projects.recordProjectTask(approvedLead, {
    ...task, taskId: randomUUID(), ownerRole: 'unapproved specialist',
  })).toMatchObject({ ok: false, error: { code: 'conflict' } });
  const unrelatedPlanId = randomUUID();
  await approvePlan(unrelatedPlanId);
  projectTaskAssignments.set(projectsScenario, {
    ...actors, lead: approvedLead, planId, unrelatedPlanId, taskId, memberPrincipalId,
    ownerRole: projectTaskOwnerRole,
    startDate: projectTaskStartDate, endDate: projectTaskEndDate,
  });
});


Given('the task has a planned date range', async ({ projectsScenario }) => {
  const state = projectTaskAssignmentFor(projectsScenario);
  expect(state).toMatchObject({ startDate: projectTaskStartDate, endDate: projectTaskEndDate });
});


Given('a team member has confirmed capacity during that range', async ({ projectsScenario }) => {
  const state = projectTaskAssignmentFor(projectsScenario);
  const member = {
    ...state.lead,
    principal: { id: state.memberPrincipalId, kind: 'user' as const, permissions: ['projects.capacity.confirm'] },
  };
  expect(await state.projects.confirmProjectMemberCapacity(member, {
    planId: state.unrelatedPlanId, memberPrincipalId: state.memberPrincipalId,
    ownerRole: state.ownerRole, startDate: '2026-03-01', endDate: '2026-03-05', capacityHours: 16,
  })).toMatchObject({ ok: true });
  expect(await state.projects.confirmProjectMemberCapacity(member, {
    planId: state.planId, memberPrincipalId: state.memberPrincipalId,
    ownerRole: 'unapproved specialist', startDate: '2026-03-01',
    endDate: '2026-03-05', capacityHours: 16,
  })).toMatchObject({ ok: false, error: { code: 'conflict' } });
  expect(await state.projects.confirmProjectMemberCapacity(member, {
    planId: randomUUID(), memberPrincipalId: state.memberPrincipalId,
    ownerRole: state.ownerRole, startDate: '2026-03-01', endDate: '2026-03-05', capacityHours: 16,
  })).toMatchObject({ ok: false, error: { code: 'not_found' } });
  expect(await state.projects.assignProjectTask(state.lead, {
    taskId: state.taskId, memberPrincipalId: state.memberPrincipalId,
  })).toMatchObject({ ok: false, error: { code: 'conflict' } });
  expect(await state.projects.confirmProjectMemberCapacity(member, {
    planId: state.planId, memberPrincipalId: state.memberPrincipalId,
    ownerRole: state.ownerRole, startDate: '2026-03-01', endDate: '2026-03-05', capacityHours: 16,
  })).toMatchObject({ ok: true });
});


When('the project lead assigns the task to that team member', async ({ projectsScenario }) => {
  const state = projectTaskAssignmentFor(projectsScenario);
  const assignment = { taskId: state.taskId, memberPrincipalId: state.memberPrincipalId };
  expect(await state.projects.assignProjectTask(state.lead, assignment)).toMatchObject({ ok: true });
  expect(await state.projects.assignProjectTask(state.lead, assignment)).toMatchObject({ ok: true });
});


Then('the team member can see the task, expected effort', async ({ projectsScenario }) => {
  const state = projectTaskAssignmentFor(projectsScenario);
  const member = {
    ...state.lead,
    principal: { id: state.memberPrincipalId, kind: 'user' as const, permissions: ['projects.task.read'] },
  };
  expect(await state.projects.getProjectTask(member, { taskId: state.taskId })).toMatchObject({
    ok: true, value: { taskId: state.taskId, title: 'Prepare the customer support guide', estimatedEffortHours: 12 },
  });
});


Then('the member can see the dates', async ({ projectsScenario }) => {
  const state = projectTaskAssignmentFor(projectsScenario);
  const member = {
    ...state.lead,
    principal: { id: state.memberPrincipalId, kind: 'user' as const, permissions: ['projects.task.read'] },
  };
  expect(await state.projects.getProjectTask(member, { taskId: state.taskId })).toMatchObject({
    ok: true, value: { startDate: state.startDate, endDate: state.endDate },
  });
});


Then('the project plan reflects the assigned capacity', async ({ projectsScenario }) => {
  const state = projectTaskAssignmentFor(projectsScenario);
  expect(await state.projects.getProjectPlanTaskAssignments(state.lead, { planId: state.planId })).toMatchObject({
    ok: true,
    value: [{
      taskId: state.taskId, memberPrincipalId: state.memberPrincipalId,
      estimatedEffortHours: 12, confirmedCapacityHours: 16,
      startDate: state.startDate, endDate: state.endDate,
    }],
  });
});

const projectResourceConflicts = new WeakMap<ProjectsScenario, {
  projects: Awaited<ReturnType<ProjectsScenario['prepareAccounts']>>['projects'];
  lead: Awaited<ReturnType<ProjectsScenario['prepareAccounts']>>['lead'];
  memberPrincipalId: ExecutionContext['principal']['id'];
  firstTaskId: string;
  secondTaskId: string;
}>();
const projectResourceConflictResults = new WeakMap<ProjectsScenario, unknown>();
