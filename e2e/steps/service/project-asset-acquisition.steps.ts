import { randomUUID } from 'node:crypto';
import { expect } from '@playwright/test';
import type { ExecutionContext, Result } from '@wyatt/kernel';
import type { ProjectsScenario } from '../../support/projects-scenario';
import { Given, When, Then } from '../../support/fixtures';
import type { BusinessNeedRequest } from '@wyatt/procurement';
import { projectAssetName as name, unavailableAssetApprovedAt } from './project-step-helpers';

type ProjectAcquisition = Pick<
  Awaited<ReturnType<ProjectsScenario['prepareAccounts']>>,
  'lead' | 'procurement'
> & {
  projectLead: ExecutionContext;
  planId: string;
  projectNeed: string;
  requestedDeliveryDate: string;
  purpose: string;
  request?: Result<BusinessNeedRequest>;
};
const projectAcquisitions = new WeakMap<ProjectsScenario, ProjectAcquisition>();

function projectAcquisitionFor(scenario: ProjectsScenario) {
  const acquisition = projectAcquisitions.get(scenario);
  if (!acquisition) throw new Error('Expected a project acquisition request scenario');
  return acquisition;
}

Given('a project requires an asset that is not in available organizational stock', async ({ projectsScenario }) => {
  const accounts = await projectsScenario.prepareAccounts();
  const { projects, workflow, lead, approver, administrator } = accounts;
  const planApprovalAction = 'projects.plan.approve';
  const projectLead: ExecutionContext = {
    ...lead,
    principal: {
      ...lead.principal,
      permissions: [...lead.principal.permissions, 'projects.asset.read', 'procurement.request.create'],
    },
  };
  const assetId = randomUUID();
  const planId = randomUUID();
  const requestedDeliveryDate = '2026-02-15';
  const group = await workflow.configureApprovalGroup(administrator, {
    name: 'Project asset acquisition approvers', approverPrincipalIds: [approver.principal.id],
  });
  if (!group.ok) throw new Error('Expected a project asset acquisition approval group');
  expect(await workflow.configureApprovalPolicy(administrator, {
    action: planApprovalAction, expression: { allOf: [{ groupId: group.value.id, mode: 'oneOf' }] },
  })).toMatchObject({ ok: true });

  expect(await projects.submitProjectPlan(lead, {
    planId,
    outcome: 'Open the support desk',
    deliverables: ['Verify network connection'],
    ownerPrincipalId: lead.principal.id,
    milestones: [{ name: 'Network verification', targetDate: requestedDeliveryDate }],
    resourceNeeds: [name],
    costEstimate: { amountMinor: 500_000, currency: 'USD' },
    assumptions: [],
  })).toMatchObject({ ok: true });
  const approvalRequests = await workflow.listApprovalRequestsForSubject(approver, {
    action: planApprovalAction, subjectId: planId,
  });
  if (!approvalRequests.ok || !approvalRequests.value[0]) throw new Error('Expected the project plan approval request');
  expect(await workflow.decideApprovalRequest({ ...approver, now: unavailableAssetApprovedAt }, {
    requestId: approvalRequests.value[0].id, decision: 'approved', reason: 'Project need and resources agreed',
  })).toMatchObject({ ok: true });
  await projectsScenario.applyApprovalDecision(planId, unavailableAssetApprovedAt);
  const approvedPlan = await projects.getProjectPlanForReview({ ...approver, now: unavailableAssetApprovedAt }, { planId });
  expect(approvedPlan).toMatchObject({
    ok: true,
    value: {
      status: 'approved',
      outcome: 'Open the support desk',
      resourceNeeds: [name],
      milestones: [{ name: 'Network verification', targetDate: requestedDeliveryDate }],
    },
  });
  if (!approvedPlan.ok) throw new Error('Expected the approved project need to be available');
  const projectNeed = approvedPlan.value.resourceNeeds[0];
  const requiredDate = approvedPlan.value.milestones[0]?.targetDate;
  if (!projectNeed || !requiredDate) throw new Error('Expected the approved project need and required date');
  const purpose = `Project plan ${planId} (${approvedPlan.value.outcome}) requires ${projectNeed} for support desk network verification`;
  projectAcquisitions.set(projectsScenario, {
    lead,
    procurement: accounts.procurement,
    projectLead: { ...projectLead, now: unavailableAssetApprovedAt },
    planId,
    projectNeed,
    requestedDeliveryDate: requiredDate,
    purpose,
  });
});

When('the project lead submits an acquisition request', async ({ projectsScenario }) => {
  const acquisition = projectAcquisitionFor(projectsScenario);
  acquisition.request = await acquisition.procurement.submitBusinessNeedRequest(acquisition.projectLead, {
    item: acquisition.projectNeed,
    quantity: 1,
    workSite: 'North Plant',
    requestedDeliveryDate: acquisition.requestedDeliveryDate,
    purpose: acquisition.purpose,
  });
});

Then('the request is referred to the authorized procurement process with its project need', async ({ projectsScenario }) => {
  const acquisition = projectAcquisitionFor(projectsScenario);
  expect(acquisition.request).toMatchObject({
    ok: true,
    value: {
      requesterPrincipalId: acquisition.lead.principal.id,
      item: acquisition.projectNeed,
      quantity: 1,
      purpose: acquisition.purpose,
      status: 'pending_review',
    },
  });
});

Then('the referral includes the required date', async ({ projectsScenario }) => {
  const { request, requestedDeliveryDate } = projectAcquisitionFor(projectsScenario);
  expect(request).toMatchObject({ ok: true, value: { requestedDeliveryDate } });
});

Then('no purchase or supplier commitment is implied before procurement approval', async ({ projectsScenario }) => {
  const { request } = projectAcquisitionFor(projectsScenario);
  expect(request).toMatchObject({
    ok: true,
    value: { status: 'pending_review', commitmentStatus: 'none' },
  });
});
