import { randomUUID } from 'node:crypto';
import { expect } from '@playwright/test';
import type { ExecutionContext } from '@wyatt/kernel';
import type { ProjectsScenario } from '../../support/projects-scenario';
import { Given, When, Then } from '../../support/fixtures';
import { projectPlanApprovalAction as action, projectPlanDecidedAt as decidedAt } from './project-step-helpers';
import { projectPlanScope as scope } from './project-step-helpers';
const budgetAction = 'projects.budget_exception.approve';
const effectiveDate = '2026-02-08';
const budgetDecidedAt = new Date('2026-02-03T00:00:00Z');
const budgetExceptions = new WeakMap<ProjectsScenario, Awaited<ReturnType<ProjectsScenario['prepareAccounts']>> & {
  approvedId: string;
  rejectedId: string;
  pendingId: string;
}>();
const budgetRationale = 'Authorize additional equipment before making commitments';

function budgetFor(scenario: ProjectsScenario) {
  const budget = budgetExceptions.get(scenario);
  if (!budget) throw new Error('Expected budget exceptions');
  return budget;
}

Given('forecast project cost exceeds the approved budget', async ({ projectsScenario }) => {
  const actors = await projectsScenario.prepareAccounts();
  const { projects, workflow, administrator, lead, approver } = actors;
  const group = await workflow.configureApprovalGroup(administrator, {
    name: 'Budget approvers', approverPrincipalIds: [approver.principal.id],
  });
  if (!group.ok) throw new Error('Expected a budget approval group');
  for (const approvalAction of [action, budgetAction]) {
    expect(await workflow.configureApprovalPolicy(administrator, {
      action: approvalAction, expression: { allOf: [{ groupId: group.value.id, mode: 'oneOf' }] },
    })).toMatchObject({ ok: true });
  }
  const planId = randomUUID();
  expect(await projects.submitProjectPlan(lead, {
    ...scope, planId, ownerPrincipalId: lead.principal.id, costEstimate: { amountMinor: 500_000, currency: 'USD' },
  })).toMatchObject({ ok: true });
  const requests = await workflow.listApprovalRequestsForSubject(approver, { action, subjectId: planId });
  if (!requests.ok || !requests.value[0]) throw new Error('Expected a project plan request');
  expect(await workflow.decideApprovalRequest({ ...approver, now: decidedAt }, {
    requestId: requests.value[0].id, decision: 'approved', reason: 'Baseline budget agreed',
  })).toMatchObject({ ok: true });
  await projectsScenario.applyApprovalDecision(planId, decidedAt);

  const approvedId = randomUUID();
  const rejectedId = randomUUID();
  const pendingId = randomUUID();
  const input = { planId, forecastAmountMinor: 630_000, proposedAmountMinor: 650_000, effectiveDate };
  const owner = { ...lead, now: decidedAt };
  expect(await projects.requestBudgetException(owner, { ...input, exceptionId: randomUUID(), forecastAmountMinor: 500_000 }))
    .toEqual({ ok: false, error: { code: 'conflict' } });
  for (const exceptionId of [approvedId, rejectedId, pendingId]) {
    expect(await projects.requestBudgetException(owner, { ...input, exceptionId })).toEqual({ ok: true, value: true });
  }
  expect(await projects.requestBudgetException(owner, { ...input, exceptionId: approvedId })).toEqual({ ok: true, value: true });
  expect(await projects.requestBudgetException(owner, { ...input, exceptionId: approvedId, proposedAmountMinor: 660_000 }))
    .toEqual({ ok: false, error: { code: 'conflict' } });
  budgetExceptions.set(projectsScenario, { ...actors, approvedId, rejectedId, pendingId });
});

When('the budget approver records an exception decision', async ({ projectsScenario }) => {
  const { workflow, lead, approver, approvedId, rejectedId } = budgetFor(projectsScenario);
  const reviewer = { ...approver, now: budgetDecidedAt };
  for (const [exceptionId, decision, reason] of [
    [approvedId, 'approved', budgetRationale],
    [rejectedId, 'rejected', 'Use the existing equipment instead'],
  ] as const) {
    const requests = await workflow.listApprovalRequestsForSubject(reviewer, { action: budgetAction, subjectId: exceptionId });
    if (!requests.ok || !requests.value[0]) throw new Error('Expected a budget review request');
    const vote = { requestId: requests.value[0].id, decision, reason };
    expect(await workflow.decideApprovalRequest({
      ...lead, now: budgetDecidedAt, principal: { ...lead.principal, permissions: ['workflow.approval.decide'] },
    }, vote)).toEqual({ ok: false, error: { code: 'forbidden' } });
    expect(await workflow.decideApprovalRequest(reviewer, vote)).toMatchObject({ ok: true });
  }
});

Then('the approved amount, decision, rationale, including its effective date, are visible to the project lead', async ({ projectsScenario }) => {
  const { projects, lead, approvedId } = budgetFor(projectsScenario);
  expect(await projects.getBudgetException({ ...lead, now: budgetDecidedAt }, { exceptionId: approvedId })).toMatchObject({
    ok: true, value: {
      decision: 'approved', rationale: [budgetRationale], approvedAmountMinor: 650_000, currency: 'USD', effectiveDate,
      effectiveFundingAmountMinor: null,
    },
  });
  expect(await projects.getBudgetException({ ...lead, now: decidedAt }, { exceptionId: approvedId }))
    .toMatchObject({ ok: true, value: { decision: 'pending', approvedAmountMinor: null, effectiveFundingAmountMinor: null } });
  expect(await projects.getBudgetException({ ...lead, now: new Date(effectiveDate) }, { exceptionId: approvedId }))
    .toMatchObject({ ok: true, value: { effectiveFundingAmountMinor: 650_000 } });
});

Then('a rejected or pending exception does not appear as approved funding', async ({ projectsScenario }) => {
  const { projects, lead, rejectedId, pendingId } = budgetFor(projectsScenario);
  for (const [exceptionId, decision] of [[rejectedId, 'rejected'], [pendingId, 'pending']] as const) {
    expect(await projects.getBudgetException({ ...lead, now: budgetDecidedAt }, { exceptionId })).toMatchObject({
      ok: true, value: { decision, approvedAmountMinor: null, effectiveFundingAmountMinor: null },
    });
  }
});
