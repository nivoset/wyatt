import { randomUUID } from 'node:crypto';
import { expect } from '@playwright/test';
import type { ExecutionContext } from '@wyatt/kernel';
import type { ProjectsScenario } from '../../support/projects-scenario';
import { Given, When, Then } from '../../support/fixtures';
import { projectPlanApprovalAction as action, projectPlanDecidedAt as decidedAt } from './project-step-helpers';
import { projectPlanScope as scope } from './project-step-helpers';
const projectCloseouts = new WeakMap<ProjectsScenario, {
  planId: string;
  lead: ExecutionContext;
  reviewer: ExecutionContext;
  projects: Awaited<ReturnType<ProjectsScenario['prepareAccounts']>>['projects'];
}>();
const closeoutTime = new Date('2026-02-21T13:00:00Z');

function closeoutFor(scenario: ProjectsScenario) {
  const closeout = projectCloseouts.get(scenario);
  if (!closeout) throw new Error('Expected an approved project ready for closeout');
  return closeout;
}

function closeoutSummary(closeout: ReturnType<typeof closeoutFor>) {
  const { planId, reviewer } = closeout;
  return {
    planId,
    outcome: 'The customer support desk opened and completed its first pilot',
    finalCostAmountMinor: 480_000,
    unresolvedRisks: [{
      item: 'Supplier response times may slip', ownerPrincipalId: reviewer.principal.id,
      disposition: 'Monitor the supplier during the first operations review',
    }],
    handoffs: [{
      item: 'Support desk operations', ownerPrincipalId: reviewer.principal.id,
      disposition: 'Transfer the operating guide and incident queue to Operations',
    }],
  };
}

Given('all required deliverables have recorded acceptance', async ({ projectsScenario }) => {
  const { projects, workflow, lead, approver, administrator } = await projectsScenario.prepareAccounts();
  const group = await workflow.configureApprovalGroup(administrator, {
    name: 'Closeout plan approvers', approverPrincipalIds: [approver.principal.id],
  });
  if (!group.ok) throw new Error('Expected a closeout plan approval group');
  expect(await workflow.configureApprovalPolicy(administrator, {
    action, expression: { allOf: [{ groupId: group.value.id, mode: 'oneOf' }] },
  })).toMatchObject({ ok: true });
  const planId = randomUUID();
  expect(await projects.submitProjectPlan(lead, {
    ...scope, planId, ownerPrincipalId: lead.principal.id, costEstimate: { amountMinor: 500_000, currency: 'USD' },
  })).toMatchObject({ ok: true });
  const requests = await workflow.listApprovalRequestsForSubject(approver, { action, subjectId: planId });
  if (!requests.ok || !requests.value[0]) throw new Error('Expected a closeout plan approval request');
  expect(await workflow.decideApprovalRequest({ ...approver, now: decidedAt }, {
    requestId: requests.value[0].id, decision: 'approved', reason: 'Closeout baseline agreed',
  })).toMatchObject({ ok: true });
  await projectsScenario.applyApprovalDecision(planId, decidedAt);

  const reviewer: ExecutionContext = {
    ...approver, principal: { ...approver.principal, permissions: [...approver.principal.permissions, 'projects.deliverable.accept'] },
  };
  const closeout = { projects, planId, lead, reviewer };
  const reviewTime = new Date('2026-02-21T10:00:00Z');
  const acceptance = { planId, deliverableIndex: 0, evidence: 'Training package reviewed and accepted' };
  expect(await projects.acceptProjectDeliverable({ ...lead, now: reviewTime }, acceptance))
    .toEqual({ ok: false, error: { code: 'forbidden' } });
  expect(await projects.acceptProjectDeliverable({ ...reviewer, now: reviewTime }, acceptance))
    .toEqual({ ok: true, value: true });
  expect(await projects.closeProject({ ...lead, now: reviewTime }, closeoutSummary(closeout)))
    .toMatchObject({ ok: false, error: { code: 'conflict', details: { missingDeliverableIndexes: [1] } } });
  expect(await projects.getProjectCloseout({ ...lead, now: reviewTime }, { planId }))
    .toMatchObject({ ok: true, value: { status: 'open', record: null } });
  expect(await projects.acceptProjectDeliverable({ ...reviewer, now: new Date('2026-02-21T12:00:00Z') }, {
    ...acceptance, deliverableIndex: 1, evidence: 'Operations witnessed the support desk pilot',
  })).toEqual({ ok: true, value: true });
  projectCloseouts.set(projectsScenario, closeout);
});

Given('open work has a named disposition', async ({ projectsScenario }) => {
  const closeout = closeoutFor(projectsScenario);
  const summary = closeoutSummary(closeout);
  expect(await closeout.projects.closeProject({ ...closeout.lead, now: closeoutTime }, {
    ...summary, handoffs: [{ ...summary.handoffs[0], disposition: '' }],
  })).toEqual({ ok: false, error: { code: 'invalid_input' } });
});

When('the project lead requests project closeout', async ({ projectsScenario }) => {
  const closeout = closeoutFor(projectsScenario);
  const { projects, lead } = closeout;
  const summary = closeoutSummary(closeout);
  const owner = { ...lead, now: closeoutTime };
  expect(await Promise.all([projects.closeProject(owner, summary), projects.closeProject(owner, summary)]))
    .toEqual([{ ok: true, value: true }, { ok: true, value: true }]);
  expect(await projects.closeProject(owner, { ...summary, finalCostAmountMinor: 490_000 }))
    .toEqual({ ok: false, error: { code: 'conflict' } });
});

Then('the closeout record summarizes outcome, final cost, unresolved risks', async ({ projectsScenario }) => {
  const closeout = closeoutFor(projectsScenario);
  const { projects, lead, planId } = closeout;
  const { outcome, finalCostAmountMinor, unresolvedRisks } = closeoutSummary(closeout);
  expect(await projects.getProjectCloseout({ ...lead, now: closeoutTime }, { planId }))
    .toMatchObject({ ok: true, value: {
      status: 'complete', record: { outcome, finalCostAmountMinor, currency: 'USD', unresolvedRisks, closedAt: closeoutTime },
    } });
});

Then('the closeout record summarizes operational handoffs', async ({ projectsScenario }) => {
  const closeout = closeoutFor(projectsScenario);
  const { projects, reviewer, planId } = closeout;
  expect(await projects.getProjectCloseout({ ...reviewer, now: closeoutTime }, { planId }))
    .toMatchObject({ ok: true, value: { record: { handoffs: closeoutSummary(closeout).handoffs } } });
});

Then('the project is not represented as complete while required acceptance remains outstanding', async ({ projectsScenario }) => {
  const { projects, lead, planId } = closeoutFor(projectsScenario);
  expect(await projects.getProjectCloseout({ ...lead, now: new Date('2026-02-21T11:00:00Z') }, { planId }))
    .toMatchObject({ ok: true, value: { status: 'open', missingDeliverableIndexes: [1], record: null } });
  expect(await projects.getProjectCloseout({
    ...lead, now: closeoutTime, organizationId: randomUUID() as ExecutionContext['organizationId'],
  }, { planId })).toEqual({ ok: false, error: { code: 'not_found' } });
});
