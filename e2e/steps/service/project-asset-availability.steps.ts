import { randomUUID } from 'node:crypto';
import { expect } from '@playwright/test';
import type { ExecutionContext, Result } from '@wyatt/kernel';
import type { ProjectsScenario } from '../../support/projects-scenario';
import { Given, When, Then } from '../../support/fixtures';
import type { BusinessNeedRequest } from '@wyatt/procurement';
import { unavailableAssetApprovedAt } from './project-step-helpers';
import { projectAssetName as name, projectAssetIntendedUse as intendedUse } from './project-step-helpers';

const unavailableAssetReviewAction = 'projects.scope_change.review';
const unavailableAssetReviewDate = '2026-02-10';
const unavailableAssets = new WeakMap<ProjectsScenario, Pick<
  Awaited<ReturnType<ProjectsScenario['prepareAccounts']>>,
  'projects' | 'workflow' | 'lead' | 'approver' | 'administrator'
> & {
  operations: ExecutionContext;
  projectLead: ExecutionContext;
  planId: string;
  assetId: string;
  changeId: string;
}>();

function unavailableAssetFor(scenario: ProjectsScenario) {
  const asset = unavailableAssets.get(scenario);
  if (!asset) throw new Error('Expected an assigned project asset');
  return asset;
}

Given('a required asset is unavailable because it is already assigned or under maintenance', async ({ projectsScenario }) => {
  const { projects, workflow, lead, approver, administrator } = await projectsScenario.prepareAccounts();
  const operations: ExecutionContext = {
    ...lead, principal: { ...lead.principal, permissions: ['projects.asset.manage', 'projects.asset.read'] },
  };
  const projectLead: ExecutionContext = {
    ...lead, principal: { ...lead.principal, permissions: ['projects.plan.submit', 'projects.asset.read'] },
  };
  const planId = randomUUID();
  const assetId = randomUUID();
  const changeId = randomUUID();
  const group = await workflow.configureApprovalGroup(administrator, {
    name: 'Unavailable asset project approvers', approverPrincipalIds: [approver.principal.id],
  });
  if (!group.ok) throw new Error('Expected an unavailable asset approval group');
  for (const approvalAction of ['projects.plan.approve', unavailableAssetReviewAction]) {
    expect(await workflow.configureApprovalPolicy(administrator, {
      action: approvalAction, expression: { allOf: [{ groupId: group.value.id, mode: 'oneOf' }] },
    })).toMatchObject({ ok: true });
  }

  const deliverables = ['Confirm network coverage', 'Verify the network connection'];
  expect(await projects.submitProjectPlan(lead, {
    planId, outcome: 'Open the support desk', deliverables, ownerPrincipalId: lead.principal.id,
    milestones: [{ name: 'Network verified', targetDate: unavailableAssetReviewDate }],
    resourceNeeds: [name], costEstimate: { amountMinor: 500_000, currency: 'USD' }, assumptions: [],
  })).toMatchObject({ ok: true });
  const requests = await workflow.listApprovalRequestsForSubject(approver, { action: 'projects.plan.approve', subjectId: planId });
  if (!requests.ok || !requests.value[0]) throw new Error('Expected the unavailable asset project plan request');
  expect(await workflow.decideApprovalRequest({ ...approver, now: unavailableAssetApprovedAt }, {
    requestId: requests.value[0].id, decision: 'approved', reason: 'Project scope and resource plan agreed',
  })).toMatchObject({ ok: true });
  await projectsScenario.applyApprovalDecision(planId, unavailableAssetApprovedAt);

  expect(await projects.registerProjectAsset(operations, { assetId, name, supportedUses: [intendedUse] }))
    .toEqual({ ok: true, value: true });
  const operationsAtApproval = { ...operations, now: unavailableAssetApprovedAt };
  expect(await projects.assignProjectAsset(operationsAtApproval, {
    assetId, planId, taskIndex: 0, custodianPrincipalId: approver.principal.id, intendedUse,
    reviewDate: unavailableAssetReviewDate,
  })).toEqual({ ok: true, value: true });

  unavailableAssets.set(projectsScenario, {
    projects, workflow, lead, approver, administrator, operations: operationsAtApproval,
    projectLead: { ...projectLead, now: unavailableAssetApprovedAt }, planId, assetId, changeId,
  });
});

When('the operations owner reviews the project asset request', async ({ projectsScenario }) => {
  const { projects, operations, planId, assetId, approver } = unavailableAssetFor(projectsScenario);
  expect(await projects.getProjectAsset(operations, { assetId })).toMatchObject({
    ok: true, value: { status: 'assigned', assignment: { planId, taskIndex: 0, reviewDate: unavailableAssetReviewDate } },
  });
  expect(await projects.assignProjectAsset(operations, {
    assetId, planId, taskIndex: 1, custodianPrincipalId: approver.principal.id, intendedUse,
    reviewDate: unavailableAssetReviewDate,
  })).toEqual({ ok: false, error: { code: 'conflict' } });
});

Then('the asset is not represented as available for the requested period', async ({ projectsScenario }) => {
  const { projects, operations, assetId } = unavailableAssetFor(projectsScenario);
  expect(await projects.getProjectAsset(operations, { assetId }))
    .toMatchObject({ ok: true, value: { status: 'assigned' } });
});

Then('the project lead can see the constraint', async ({ projectsScenario }) => {
  const { projects, projectLead, planId, assetId, approver } = unavailableAssetFor(projectsScenario);
  expect(await projects.getProjectAsset(projectLead, { assetId })).toMatchObject({
    ok: true, value: {
      status: 'assigned',
      assignment: { planId, taskIndex: 0, custodianPrincipalId: approver.principal.id, reviewDate: unavailableAssetReviewDate },
    },
  });
});

Then('the project lead can request an approved substitute or schedule change', async ({ projectsScenario }) => {
  const { projects, workflow, lead, approver, planId, assetId, changeId } = unavailableAssetFor(projectsScenario);
  const change = {
    planId,
    changeId,
    deliverable: 'Verify the network connection after the tester becomes available',
    impacts: {
      schedule: 'Move network verification to after 2026-02-10',
      capacity: 'Keep the current project team',
      cost: 'No additional cost requested',
      risk: 'The support desk launch remains blocked until network verification is complete',
      acceptance: 'Network coverage is confirmed before launch',
    },
  };
  expect(await projects.proposeScopeChange({ ...lead, now: unavailableAssetApprovedAt }, change))
    .toEqual({ ok: true, value: true });
  expect(await projects.getScopeChangeForReview({ ...approver, now: unavailableAssetApprovedAt }, { changeId }))
    .toMatchObject({ ok: true, value: change });
  expect(await workflow.listApprovalRequestsForSubject(approver, {
    action: unavailableAssetReviewAction, subjectId: changeId,
  })).toMatchObject({ ok: true, value: [{ approverPrincipalId: approver.principal.id, actionable: true }] });
  expect(await projects.getProjectPlanForReview({ ...approver, now: unavailableAssetApprovedAt }, { planId }))
    .toMatchObject({
      ok: true,
      value: {
        status: 'approved',
        deliverables: ['Confirm network coverage', 'Verify the network connection'],
        milestones: [{ name: 'Network verified', targetDate: unavailableAssetReviewDate }],
      },
    });
  expect(await projects.getProjectAsset({ ...lead, now: unavailableAssetApprovedAt, principal: {
    ...lead.principal, permissions: ['projects.asset.read'],
  } }, { assetId })).toMatchObject({ ok: true, value: { status: 'assigned' } });
});
