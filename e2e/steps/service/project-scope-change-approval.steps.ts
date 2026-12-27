import { randomUUID } from 'node:crypto';
import { expect } from '@playwright/test';
import type { ExecutionContext } from '@wyatt/kernel';
import type { ProjectsScenario } from '../../support/projects-scenario';
import { Given, When, Then } from '../../support/fixtures';
import { projectPlanApprovalAction as action, projectPlanDecidedAt as decidedAt } from './project-step-helpers';
import { projectPlanScope as scope } from './project-step-helpers';
const scopeChangeAction = 'projects.scope_change.review';
const changes = new WeakMap<ProjectsScenario, Awaited<ReturnType<ProjectsScenario['prepareAccounts']>> & {
  planId: string;
  changeId: string;
  deliverable: string;
}>();
const impacts = {
  schedule: 'Add two days to the pilot',
  capacity: 'Assign one additional specialist',
  cost: 'Allocate USD 1,500',
  risk: 'Training may be delayed',
  acceptance: 'The desk can route after-hours requests',
};

function changeFor(scenario: ProjectsScenario) {
  const change = changes.get(scenario);
  if (!change) throw new Error('Expected a proposed scope change');
  return change;
}

Given('an approved project has a baseline scope', async ({ projectsScenario }) => {
  const actors = await projectsScenario.prepareAccounts();
  const { workflow, projects, administrator, lead, approver } = actors;
  const group = await workflow.configureApprovalGroup(administrator, {
    name: 'Project governance', approverPrincipalIds: [approver.principal.id],
  });
  if (!group.ok) throw new Error('Expected a governance approval group');
  for (const approvalAction of [action, scopeChangeAction]) {
    expect(await workflow.configureApprovalPolicy(administrator, {
      action: approvalAction, expression: { allOf: [{ groupId: group.value.id, mode: 'oneOf' }] },
    })).toMatchObject({ ok: true });
  }
  const planId = randomUUID();
  expect(await projects.submitProjectPlan(lead, {
    ...scope, planId, ownerPrincipalId: lead.principal.id, costEstimate: { amountMinor: 500_000, currency: 'USD' },
  })).toMatchObject({ ok: true });
  const assignments = await workflow.listApprovalRequestsForSubject(approver, { action, subjectId: planId });
  if (!assignments.ok || !assignments.value[0]) throw new Error('Expected the baseline approval request');
  expect(await workflow.decideApprovalRequest({ ...approver, now: decidedAt }, {
    requestId: assignments.value[0].id, decision: 'approved', reason: 'Baseline agreed',
  })).toMatchObject({ ok: true });
  await projectsScenario.applyApprovalDecision(planId, decidedAt);
  changes.set(projectsScenario, { ...actors, planId, changeId: randomUUID(), deliverable: '' });
});

Given('the project has a requested additional deliverable', async ({ projectsScenario }) => {
  changeFor(projectsScenario).deliverable = 'After-hours escalation guide';
});

When('the project lead records the proposed scope change', async ({ projectsScenario }) => {
  const { projects, planId, changeId, deliverable, lead } = changeFor(projectsScenario);
  const actor = { ...lead, now: decidedAt };
  const input = { planId, changeId, deliverable, impacts };
  expect(await projects.proposeScopeChange(actor, input)).toEqual({ ok: true, value: true });
  expect(await projects.proposeScopeChange(actor, input)).toEqual({ ok: true, value: true });
  expect(await projects.proposeScopeChange(actor, { ...input, deliverable: 'Different request' }))
    .toEqual({ ok: false, error: { code: 'conflict' } });
});

Then('the change is distinguishable from the approved baseline', async ({ projectsScenario }) => {
  const { projects, planId, changeId, deliverable, approver } = changeFor(projectsScenario);
  const reviewer = { ...approver, now: decidedAt };
  expect(await projects.getScopeChangeForReview(reviewer, { changeId })).toMatchObject({
    ok: true, value: { planId, changeId, deliverable, submittedAt: decidedAt },
  });
  expect(await projects.getProjectPlanForReview(reviewer, { planId }))
    .toMatchObject({ ok: true, value: { status: 'approved', deliverables: scope.deliverables } });
});

Then('impacts on schedule, capacity, cost, risk, as well as acceptance are available for decision', async ({ projectsScenario }) => {
  const { projects, workflow, changeId, approver } = changeFor(projectsScenario);
  const reviewer = { ...approver, now: decidedAt };
  expect(await workflow.listApprovalRequestsForSubject(reviewer, { action: scopeChangeAction, subjectId: changeId }))
    .toMatchObject({ ok: true, value: [{ approverPrincipalId: approver.principal.id, actionable: true }] });
  expect(await projects.getScopeChangeForReview(reviewer, { changeId })).toMatchObject({ ok: true, value: { impacts } });
  expect(await projects.getScopeChangeForReview({
    ...reviewer, organizationId: randomUUID() as ExecutionContext['organizationId'],
  }, { changeId })).toEqual({ ok: false, error: { code: 'not_found' } });
});

Then('no changed baseline is implied before approval', async ({ projectsScenario }) => {
  const { projects, planId, approver } = changeFor(projectsScenario);
  expect(await projects.getProjectPlanForReview({ ...approver, now: decidedAt }, { planId })).toMatchObject({
    ok: true, value: { ...scope, status: 'approved', decision: { reasons: ['Baseline agreed'] } },
  });
});
