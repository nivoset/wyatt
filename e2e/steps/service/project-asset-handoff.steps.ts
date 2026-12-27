import { randomUUID } from 'node:crypto';
import { expect } from '@playwright/test';
import type { ExecutionContext, Result } from '@wyatt/kernel';
import type { ProjectsScenario } from '../../support/projects-scenario';
import { Given, When, Then } from '../../support/fixtures';
import type { BusinessNeedRequest } from '@wyatt/procurement';
import { projectAssetName as name, projectAssetIntendedUse as intendedUse } from './project-step-helpers';

type ProjectAssetHandoffScenario = {
  projects: Awaited<ReturnType<ProjectsScenario['prepareAccounts']>>['projects'];
  operations: ExecutionContext;
  assetReader: ExecutionContext;
  assetId: string;
  previousCustodianPrincipalId: string;
  nextCustodianPrincipalId: string;
  handoffAt: Date;
};
const projectAssetHandoffs = new WeakMap<ProjectsScenario, ProjectAssetHandoffScenario>();
const projectAssetHandoffAt = new Date('2026-01-22T00:00:00Z');
const projectAssetHandoffReviewDate = '2026-02-10';
const projectAssetHandoffAssignmentAt = new Date('2026-01-21T00:00:00Z');

function projectAssetHandoffFor(scenario: ProjectsScenario) {
  const handoff = projectAssetHandoffs.get(scenario);
  if (!handoff) throw new Error('Expected an assigned project asset handoff');
  return handoff;
}

Given('an assigned asset must move from one project custodian to another', async ({ projectsScenario }) => {
  const { projects, workflow, lead, approver, administrator } = await projectsScenario.prepareAccounts();
  const operations: ExecutionContext = {
    ...administrator,
    principal: { ...administrator.principal, permissions: ['projects.asset.manage', 'projects.asset.read'] },
  };
  const assetReader: ExecutionContext = {
    ...approver, principal: { ...approver.principal, permissions: ['projects.asset.read'] },
  };
  const planApprovalAction = 'projects.plan.approve';
  const assetId = randomUUID();
  const planId = randomUUID();
  const previousCustodianPrincipalId = lead.principal.id;
  const nextCustodianPrincipalId = approver.principal.id;
  const group = await workflow.configureApprovalGroup(administrator, {
    name: 'Project asset handoff approvers', approverPrincipalIds: [approver.principal.id],
  });
  if (!group.ok) throw new Error('Expected a project asset handoff approval group');
  expect(await workflow.configureApprovalPolicy(administrator, {
    action: planApprovalAction, expression: { allOf: [{ groupId: group.value.id, mode: 'oneOf' }] },
  })).toMatchObject({ ok: true });
  expect(await projects.submitProjectPlan(lead, {
    planId,
    outcome: 'Open the support desk',
    deliverables: ['Confirm network coverage'],
    ownerPrincipalId: lead.principal.id,
    milestones: [{ name: 'Network verified', targetDate: projectAssetHandoffReviewDate }],
    resourceNeeds: [name],
    costEstimate: { amountMinor: 500_000, currency: 'USD' },
    assumptions: [],
  })).toMatchObject({ ok: true });
  const approvalRequests = await workflow.listApprovalRequestsForSubject(approver, {
    action: planApprovalAction, subjectId: planId,
  });
  if (!approvalRequests.ok || !approvalRequests.value[0]) throw new Error('Expected the project plan approval request');
  expect(await workflow.decideApprovalRequest({ ...approver, now: projectAssetHandoffAssignmentAt }, {
    requestId: approvalRequests.value[0].id, decision: 'approved', reason: 'Project resource plan agreed',
  })).toMatchObject({ ok: true });
  await projectsScenario.applyApprovalDecision(planId, projectAssetHandoffAssignmentAt);
  expect(await projects.registerProjectAsset(operations, { assetId, name, supportedUses: [intendedUse] }))
    .toEqual({ ok: true, value: true });
  const operationsAtApproval = { ...operations, now: projectAssetHandoffAssignmentAt };
  const readerAtApproval = { ...assetReader, now: projectAssetHandoffAssignmentAt };
  expect(await projects.assignProjectAsset(operationsAtApproval, {
    assetId, planId, taskIndex: 0, custodianPrincipalId: previousCustodianPrincipalId, intendedUse,
    reviewDate: projectAssetHandoffReviewDate,
  })).toEqual({ ok: true, value: true });
  expect(await projects.getProjectAsset(readerAtApproval, { assetId })).toMatchObject({
    ok: true, value: { status: 'assigned', assignment: { custodianPrincipalId: previousCustodianPrincipalId } },
  });
  projectAssetHandoffs.set(projectsScenario, {
    projects,
    operations: { ...operations, now: projectAssetHandoffAt },
    assetReader: { ...assetReader, now: projectAssetHandoffAt },
    assetId,
    previousCustodianPrincipalId,
    nextCustodianPrincipalId,
    handoffAt: projectAssetHandoffAt,
  });
});

When('the operations owner records the handoff', async ({ projectsScenario }) => {
  const handoff = projectAssetHandoffFor(projectsScenario);
  expect(await handoff.projects.recordProjectAssetHandoff(handoff.operations, {
    assetId: handoff.assetId,
    fromCustodianPrincipalId: handoff.previousCustodianPrincipalId,
    toCustodianPrincipalId: handoff.nextCustodianPrincipalId,
  })).toEqual({ ok: true, value: true });
});

Then('the current custodian is visible', async ({ projectsScenario }) => {
  const handoff = projectAssetHandoffFor(projectsScenario);
  const current = await handoff.projects.getProjectAsset(handoff.assetReader, { assetId: handoff.assetId });
  expect(current).toMatchObject({
    ok: true, value: {
      status: 'assigned',
      assignment: {
        custodianPrincipalId: handoff.nextCustodianPrincipalId,
        assignedAt: projectAssetHandoffAssignmentAt,
      },
    },
  });
});

Then('the handoff date is visible in the asset history', async ({ projectsScenario }) => {
  const handoff = projectAssetHandoffFor(projectsScenario);
  expect(await handoff.projects.getProjectAssetHandoffHistory(handoff.assetReader, { assetId: handoff.assetId }))
    .toMatchObject({
      ok: true,
      value: [{
        assetId: handoff.assetId,
        fromCustodianPrincipalId: handoff.previousCustodianPrincipalId,
        toCustodianPrincipalId: handoff.nextCustodianPrincipalId,
        recordedByPrincipalId: handoff.operations.principal.id,
        handedOffAt: handoff.handoffAt,
      }],
    });
});

Then('the prior custodian is no longer shown as the current custodian', async ({ projectsScenario }) => {
  const handoff = projectAssetHandoffFor(projectsScenario);
  const current = await handoff.projects.getProjectAsset(handoff.assetReader, { assetId: handoff.assetId });
  if (!current.ok || current.value.status !== 'assigned') throw new Error('Expected the asset to remain assigned');
  expect(current.value.assignment.custodianPrincipalId).not.toBe(handoff.previousCustodianPrincipalId);
});
