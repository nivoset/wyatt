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

Given('a team member is already committed beyond their recorded capacity for the same period', async ({ projectsScenario }) => {
  const actors = await projectsScenario.prepareAccounts();
  const { projects, workflow, administrator, approver, lead } = actors;
  const action = 'projects.plan.approve';
  const group = await workflow.configureApprovalGroup(administrator, {
    name: 'Resource conflict approvers', approverPrincipalIds: [approver.principal.id],
  });
  if (!group.ok) throw new Error('Expected a project plan approval group');
  expect(await workflow.configureApprovalPolicy(administrator, {
    action, expression: { allOf: [{ groupId: group.value.id, mode: 'oneOf' }] },
  })).toMatchObject({ ok: true });
  const planId = randomUUID();
  expect(await projects.submitProjectPlan(lead, {
    outcome: 'Deliver the customer support guide',
    deliverables: ['Customer support escalation guide'],
    milestones: [{ name: 'Guide delivered', targetDate: '2026-03-10' }],
    resourceNeeds: ['support specialist'],
    assumptions: ['Workspace access is available'],
    planId, ownerPrincipalId: lead.principal.id,
    costEstimate: { amountMinor: 100_000, currency: 'USD' },
  })).toMatchObject({ ok: true });
  const requests = await workflow.listApprovalRequestsForSubject(approver, { action, subjectId: planId });
  if (!requests.ok || !requests.value[0]) throw new Error('Expected a project plan approval request');
  const approvalTime = new Date('2026-02-20T09:00:00Z');
  expect(await workflow.decideApprovalRequest({ ...approver, now: approvalTime }, {
    requestId: requests.value[0].id, decision: 'approved', reason: 'Scope and capacity confirmed',
  })).toMatchObject({ ok: true });
  await projectsScenario.applyApprovalDecision(planId, approvalTime);
  const approvedLead = { ...lead, now: approvalTime };
  const memberPrincipalId = 'member:opaque-principal' as ExecutionContext['principal']['id'];
  const firstTaskId = randomUUID();
  const secondTaskId = randomUUID();
  for (const task of [
    { taskId: firstTaskId, title: 'Prepare the customer support guide', estimatedEffortHours: 12 },
    { taskId: secondTaskId, title: 'Review the customer support guide', estimatedEffortHours: 8 },
  ]) {
    expect(await projects.recordProjectTask(approvedLead, {
      ...task, planId, ownerRole: 'support specialist',
      startDate: '2026-03-02', endDate: '2026-03-03',
    })).toMatchObject({ ok: true });
  }
  const member = {
    ...approvedLead,
    principal: { id: memberPrincipalId, kind: 'user' as const, permissions: ['projects.capacity.confirm'] },
  };
  expect(await projects.confirmProjectMemberCapacity(member, {
    planId, memberPrincipalId, ownerRole: 'support specialist',
    startDate: '2026-03-02', endDate: '2026-03-03', capacityHours: 16,
  })).toMatchObject({ ok: true });
  expect(await projects.assignProjectTask(approvedLead, {
    taskId: firstTaskId, memberPrincipalId,
  })).toMatchObject({ ok: true });
  projectResourceConflicts.set(projectsScenario, {
    projects, lead: approvedLead, memberPrincipalId, firstTaskId, secondTaskId,
  });
});


When('the project lead requests that team member for another project task', async ({ projectsScenario }) => {
  const state = projectResourceConflicts.get(projectsScenario);
  if (!state) throw new Error('Expected prepared project resource conflict');
  const conflict = await state.projects.assignProjectTask(state.lead, {
    taskId: state.secondTaskId, memberPrincipalId: state.memberPrincipalId,
  });
  projectResourceConflictResults.set(projectsScenario, conflict);
});


Then('the capacity conflict is visible before the assignment is confirmed', async ({ projectsScenario }) => {
  const state = projectResourceConflicts.get(projectsScenario);
  if (!state) throw new Error('Expected prepared project resource conflict');
  expect(projectResourceConflictResults.get(projectsScenario)).toMatchObject({ ok: false, error: { code: 'conflict' } });
});


Then('the project lead can leave the assignment pending or seek an authorized reallocation', async ({ projectsScenario }) => {
  const state = projectResourceConflicts.get(projectsScenario);
  if (!state) throw new Error('Expected prepared project resource conflict');
  const lead = {
    ...state.lead,
    principal: { ...state.lead.principal, permissions: ['projects.plan.submit', 'projects.task.read'] },
  };
  expect(await state.projects.getProjectTask(lead, { taskId: state.secondTaskId })).toMatchObject({
    ok: true, value: { taskId: state.secondTaskId, assignedMemberPrincipalId: null },
  });
});
type ProjectTaskReforecastState = Awaited<ReturnType<ProjectsScenario['prepareAccounts']>> & {
  planId: string;
  taskId: string;
  approvalTime: Date;
  ownerRole: string;
  taskOwner: ExecutionContext;
  originalEndDate: string;
  forecastCompletionDate: string;
  linkedMilestoneDate: string;
  unrelatedMilestoneDate: string;
  unlinkedTaskId: string;
};

const projectTaskReforecast = new WeakMap<ProjectsScenario, ProjectTaskReforecastState>();

function projectTaskReforecastFor(scenario: ProjectsScenario) {
  const state = projectTaskReforecast.get(scenario);
  if (!state) throw new Error('Expected an approved plan with a delayed project task');
  return state;
}


Given('a task owner reports that a dependency delay changes the forecast completion date', async ({ projectsScenario }) => {
  const actors = await projectsScenario.prepareAccounts();
  const { projects, workflow, administrator, approver, lead } = actors;
  const approvalAction = 'projects.plan.approve';
  const group = await workflow.configureApprovalGroup(administrator, {
    name: 'Reforecast plan approvers', approverPrincipalIds: [approver.principal.id],
  });
  if (!group.ok) throw new Error('Expected a project plan approval group');
  expect(await workflow.configureApprovalPolicy(administrator, {
    action: approvalAction, expression: { allOf: [{ groupId: group.value.id, mode: 'oneOf' }] },
  })).toMatchObject({ ok: true });
  const planId = randomUUID();
  const linkedMilestoneDate = '2026-03-10';
  const unrelatedMilestoneDate = '2026-03-20';
  const ownerRole = 'support specialist';
  expect(await projects.submitProjectPlan(lead, {
    outcome: 'Deliver the customer support guide',
    deliverables: ['Customer support escalation guide'],
    milestones: [
      { name: 'Guide delivered', targetDate: linkedMilestoneDate },
      { name: 'Unrelated training completed', targetDate: unrelatedMilestoneDate },
    ],
    resourceNeeds: [ownerRole, 'project coordinator'],
    assumptions: ['Workspace access is available'],
    planId,
    ownerPrincipalId: lead.principal.id,
    costEstimate: { amountMinor: 100_000, currency: 'USD' },
  })).toMatchObject({ ok: true });
  const requests = await workflow.listApprovalRequestsForSubject(approver, { action: approvalAction, subjectId: planId });
  if (!requests.ok || !requests.value[0]) throw new Error('Expected a project plan approval request');
  const approvalTime = new Date('2026-02-20T09:00:00Z');
  expect(await workflow.decideApprovalRequest({ ...approver, now: approvalTime }, {
    requestId: requests.value[0].id, decision: 'approved', reason: 'Scope and capacity confirmed',
  })).toMatchObject({ ok: true });
  await projectsScenario.applyApprovalDecision(planId, approvalTime);

  const taskId = randomUUID();
  const unlinkedTaskId = randomUUID();
  const originalEndDate = '2026-03-03';
  const approvedLead = {
    ...lead,
    now: approvalTime,
    principal: { ...lead.principal, permissions: [...lead.principal.permissions, 'projects.task.read'] },
  };
  const taskOwner = {
    ...approvedLead,
    principal: {
      id: randomUUID() as ExecutionContext['principal']['id'],
      kind: 'user' as const,
      permissions: ['projects.capacity.confirm', 'projects.task.report_delay'],
    },
  };
  const invalidTaskId = randomUUID();
  expect(await projects.recordProjectTask(approvedLead, {
    taskId: invalidTaskId, planId, title: 'Prepare an out-of-plan task',
    ownerRole, estimatedEffortHours: 12,
    startDate: '2026-03-02', endDate: originalEndDate, milestoneIndex: 2,
  })).toMatchObject({ ok: false, error: { code: 'invalid_input' } });
  expect(await projects.getProjectTask(approvedLead, { taskId: invalidTaskId }))
    .toMatchObject({ ok: false, error: { code: 'not_found' } });
  expect(await projects.confirmProjectMemberCapacity(taskOwner, {
    planId, memberPrincipalId: taskOwner.principal.id, ownerRole,
    startDate: '2026-03-02', endDate: originalEndDate, capacityHours: 16,
  })).toMatchObject({ ok: true });
  expect(await projects.recordProjectTask(approvedLead, {
    taskId, planId, title: 'Prepare the customer support guide',
    ownerRole, estimatedEffortHours: 12,
    startDate: '2026-03-02', endDate: originalEndDate, milestoneIndex: 0,
  })).toMatchObject({ ok: true });
  expect(await projects.recordProjectTask(approvedLead, {
    taskId: unlinkedTaskId, planId, title: 'Review the customer support guide',
    ownerRole, estimatedEffortHours: 4,
    startDate: '2026-03-02', endDate: originalEndDate,
  })).toMatchObject({ ok: true });
  expect(await projects.assignProjectTask(approvedLead, {
    taskId, memberPrincipalId: taskOwner.principal.id,
  })).toMatchObject({ ok: true });
  expect(await projects.assignProjectTask(approvedLead, {
    taskId: unlinkedTaskId, memberPrincipalId: taskOwner.principal.id,
  })).toMatchObject({ ok: true });
  const forecastCompletionDate = '2026-03-17';
  const reportTime = new Date('2026-02-20T09:30:00Z');
  const reportingTaskOwner = { ...taskOwner, now: reportTime };
  const preAssignmentTaskOwner = { ...taskOwner, now: new Date('2026-02-20T08:59:00Z') };
  expect(await projects.reportProjectTaskDelay(preAssignmentTaskOwner, {
    taskId, forecastCompletionDate,
  })).toMatchObject({ ok: false, error: { code: 'conflict' } });
  expect(await projects.getProjectTaskForecastReview({ ...approvedLead, now: reportTime }, { taskId }))
    .toMatchObject({ ok: false, error: { code: 'not_found' } });
  expect(await projects.reportProjectTaskDelay(reportingTaskOwner, {
    taskId, forecastCompletionDate: originalEndDate,
  })).toMatchObject({ ok: false, error: { code: 'invalid_input' } });
  expect(await projects.reportProjectTaskDelay(reportingTaskOwner, {
    taskId, forecastCompletionDate: '2026-03-02',
  })).toMatchObject({ ok: false, error: { code: 'invalid_input' } });
  const otherTaskReporter = {
    ...taskOwner,
    principal: { ...taskOwner.principal, id: approver.principal.id },
  };
  expect(await projects.reportProjectTaskDelay({ ...otherTaskReporter, now: reportTime }, {
    taskId, forecastCompletionDate,
  })).toMatchObject({ ok: false, error: { code: 'forbidden' } });
  expect(await projects.reportProjectTaskDelay(reportingTaskOwner, { taskId, forecastCompletionDate }))
    .toMatchObject({ ok: true });
  expect(await projects.reportProjectTaskDelay(reportingTaskOwner, {
    taskId: unlinkedTaskId, forecastCompletionDate,
  })).toMatchObject({ ok: true });
  projectTaskReforecast.set(projectsScenario, {
    ...actors, lead: approvedLead, taskOwner,
    planId, taskId, unlinkedTaskId, ownerRole, originalEndDate, approvalTime,
    forecastCompletionDate, linkedMilestoneDate, unrelatedMilestoneDate,
  });
});
