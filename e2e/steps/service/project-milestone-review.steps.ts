import { randomUUID } from 'node:crypto';
import { expect } from '@playwright/test';
import type { ExecutionContext } from '@wyatt/kernel';
import type { ProjectsScenario } from '../../support/projects-scenario';
import { Given, When, Then } from '../../support/fixtures';
import { projectPlanApprovalAction as action, projectPlanDecidedAt as decidedAt } from './project-step-helpers';
import { projectPlanScope as scope } from './project-step-helpers';
const milestoneReviews = new WeakMap<ProjectsScenario, {
  planId: string;
  lead: ExecutionContext;
  ownerId: string;
  projects: Awaited<ReturnType<ProjectsScenario['prepareAccounts']>>['projects'];
}>();
const milestoneTarget = '2026-02-10';
const milestoneForecast = '2026-02-15';
const milestoneReviewDate = new Date('2026-02-12T12:00:00Z');

function milestoneFor(scenario: ProjectsScenario) {
  const milestone = milestoneReviews.get(scenario);
  if (!milestone) throw new Error('Expected a project milestone');
  return milestone;
}

Given('a project milestone has a target date', async ({ projectsScenario }) => {
  const { projects, workflow, lead, approver, administrator } = await projectsScenario.prepareAccounts();
  const group = await workflow.configureApprovalGroup(administrator, {
    name: 'Milestone plan approvers', approverPrincipalIds: [approver.principal.id],
  });
  if (!group.ok) throw new Error('Expected a milestone approval group');
  expect(await workflow.configureApprovalPolicy(administrator, {
    action, expression: { allOf: [{ groupId: group.value.id, mode: 'oneOf' }] },
  })).toMatchObject({ ok: true });
  const planId = randomUUID();
  expect(await projects.submitProjectPlan(lead, {
    ...scope, planId, ownerPrincipalId: lead.principal.id,
    milestones: [{ name: 'Pilot begins', targetDate: milestoneTarget }],
    costEstimate: { amountMinor: 500_000, currency: 'USD' },
  })).toMatchObject({ ok: true });
  const requests = await workflow.listApprovalRequestsForSubject(approver, { action, subjectId: planId });
  if (!requests.ok || !requests.value[0]) throw new Error('Expected a milestone plan approval request');
  expect(await workflow.decideApprovalRequest({ ...approver, now: decidedAt }, {
    requestId: requests.value[0].id, decision: 'approved', reason: 'Milestone schedule agreed',
  })).toMatchObject({ ok: true });
  await projectsScenario.applyApprovalDecision(planId, decidedAt);
  milestoneReviews.set(projectsScenario, { planId, lead, ownerId: approver.principal.id, projects });
});

Given('it remains incomplete after that date', async ({ projectsScenario }) => {
  const { projects, planId, lead, ownerId } = milestoneFor(projectsScenario);
  const targetDay = { ...lead, now: new Date(`${milestoneTarget}T23:59:59Z`) };
  const input = { planId, milestoneIndex: 0, ownerPrincipalId: ownerId, completed: false, forecastDate: milestoneForecast };
  expect(await projects.recordMilestoneProgress(targetDay, input)).toEqual({ ok: true, value: true });
  expect(await projects.recordMilestoneProgress(targetDay, input)).toEqual({ ok: true, value: true });
  expect(await projects.recordMilestoneProgress(targetDay, { ...input, forecastDate: '2026-02-18' }))
    .toEqual({ ok: false, error: { code: 'conflict' } });
  expect(await projects.getMilestoneReview(targetDay, { planId, milestoneIndex: 0 }))
    .toMatchObject({ ok: true, value: { status: 'incomplete', targetDate: milestoneTarget } });
  expect(await projects.recordMilestoneProgress({ ...lead, now: new Date('2026-02-16T00:00:00Z') }, {
    ...input, completed: true,
  })).toEqual({ ok: true, value: true });
});

When('the project lead reviews the milestone', async ({ projectsScenario }) => {
  const { projects, lead, planId } = milestoneFor(projectsScenario);
  expect(await projects.getMilestoneReview({ ...lead, now: milestoneReviewDate }, { planId, milestoneIndex: 0 }))
    .toMatchObject({ ok: true, value: { name: 'Pilot begins', targetDate: milestoneTarget } });
  expect(await projects.getMilestoneReview({
    ...lead, now: milestoneReviewDate, organizationId: randomUUID() as ExecutionContext['organizationId'],
  }, { planId, milestoneIndex: 0 })).toEqual({ ok: false, error: { code: 'not_found' } });
});

Then('the milestone is shown as late with its owner', async ({ projectsScenario }) => {
  const { projects, lead, planId, ownerId } = milestoneFor(projectsScenario);
  expect(await projects.getMilestoneReview({ ...lead, now: milestoneReviewDate }, { planId, milestoneIndex: 0 }))
    .toMatchObject({ ok: true, value: { status: 'late', ownerPrincipalId: ownerId } });
  expect(await projects.getMilestoneReview({ ...lead, now: new Date('2026-02-16T00:00:00Z') }, { planId, milestoneIndex: 0 }))
    .toMatchObject({ ok: true, value: { status: 'completed' } });
});

Then('the current forecast is shown', async ({ projectsScenario }) => {
  const { projects, lead, planId } = milestoneFor(projectsScenario);
  expect(await projects.getMilestoneReview({ ...lead, now: milestoneReviewDate }, { planId, milestoneIndex: 0 }))
    .toMatchObject({ ok: true, value: { forecastDate: milestoneForecast, targetDate: milestoneTarget } });
});
