import { randomUUID } from 'node:crypto';
import { expect } from '@playwright/test';
import type { ExecutionContext } from '@wyatt/kernel';
import type { ProjectsScenario } from '../../support/projects-scenario';
import { Given, When, Then } from '../../support/fixtures';
import { projectPlanApprovalAction as action, projectPlanDecidedAt as decidedAt } from './project-step-helpers';
import { projectPlanScope as scope } from './project-step-helpers';
const riskAction = 'projects.risk.disposition';
const risks = new WeakMap<ProjectsScenario, Awaited<ReturnType<ProjectsScenario['prepareAccounts']>> & {
  riskId: string;
  planId: string;
}>();
const riskDetails = {
  risk: 'A supplier may miss the delivery date',
  impact: 'The pilot could open a week late',
  requestedDecision: 'Decide whether to authorize an alternate supplier',
  exposure: 8,
  tolerance: 8,
  leadAuthority: 7,
};

function riskFor(scenario: ProjectsScenario) {
  const risk = risks.get(scenario);
  if (!risk) throw new Error('Expected a recorded project risk');
  return risk;
}

Given("a project risk exceeds the recorded tolerance or the lead's decision authority", async ({ projectsScenario }) => {
  const actors = await projectsScenario.prepareAccounts();
  const { projects, workflow, lead, approver, administrator } = actors;
  const group = await workflow.configureApprovalGroup(administrator, {
    name: 'Project risk governance', approverPrincipalIds: [approver.principal.id],
  });
  if (!group.ok) throw new Error('Expected a risk governance group');
  for (const approvalAction of [action, riskAction]) {
    expect(await workflow.configureApprovalPolicy(administrator, {
      action: approvalAction, expression: { allOf: [{ groupId: group.value.id, mode: 'oneOf' }] },
    })).toMatchObject({ ok: true });
  }
  const planId = randomUUID();
  expect(await projects.submitProjectPlan(lead, {
    ...scope, planId, ownerPrincipalId: lead.principal.id, costEstimate: { amountMinor: 500_000, currency: 'USD' },
  })).toMatchObject({ ok: true });
  const riskId = randomUUID();
  const payload = { ...riskDetails, planId, riskId, ownerPrincipalId: lead.principal.id };
  expect(await projects.recordProjectRisk(lead, payload)).toEqual({ ok: true, value: true });
  expect(await projects.getProjectRiskForReview(approver, { riskId }))
    .toEqual({ ok: false, error: { code: 'not_found' } });
  const withinLimits = randomUUID();
  expect(await projects.recordProjectRisk(lead, { ...payload, riskId: withinLimits, exposure: 7 }))
    .toEqual({ ok: true, value: true });
  expect(await projects.escalateProjectRisk(lead, { riskId: withinLimits }))
    .toEqual({ ok: false, error: { code: 'conflict' } });
  risks.set(projectsScenario, { ...actors, planId, riskId });
});

When('the project lead escalates the risk', async ({ projectsScenario }) => {
  const { projects, lead, approver, riskId } = riskFor(projectsScenario);
  expect(await projects.escalateProjectRisk(approver, { riskId })).toEqual({ ok: false, error: { code: 'forbidden' } });
  expect(await Promise.all([projects.escalateProjectRisk(lead, { riskId }), projects.escalateProjectRisk(lead, { riskId })]))
    .toEqual([{ ok: true, value: true }, { ok: true, value: true }]);
});

Then('the responsible governance role receives the risk, impact, owner', async ({ projectsScenario }) => {
  const { projects, workflow, lead, approver, planId, riskId } = riskFor(projectsScenario);
  expect(await workflow.listApprovalRequestsForSubject(approver, { action: riskAction, subjectId: riskId }))
    .toMatchObject({ ok: true, value: [{ approverPrincipalId: approver.principal.id, actionable: true }] });
  expect(await projects.getProjectRiskForReview({
    ...approver, organizationId: randomUUID() as ExecutionContext['organizationId'],
  }, { riskId })).toEqual({ ok: false, error: { code: 'not_found' } });
  expect(await projects.getProjectRiskForReview(approver, { riskId })).toMatchObject({
    ok: true, value: { planId, riskId, risk: riskDetails.risk, impact: riskDetails.impact, ownerPrincipalId: lead.principal.id },
  });
});

Then('the role receives the requested decision', async ({ projectsScenario }) => {
  const { projects, approver, riskId } = riskFor(projectsScenario);
  expect(await projects.getProjectRiskForReview(approver, { riskId }))
    .toMatchObject({ ok: true, value: { requestedDecision: riskDetails.requestedDecision } });
});

Then('the risk remains open until an authorized disposition is recorded', async ({ projectsScenario }) => {
  const { projects, workflow, lead, approver, riskId } = riskFor(projectsScenario);
  const reviewer = { ...approver, now: decidedAt };
  expect(await projects.getProjectRiskForReview(reviewer, { riskId }))
    .toMatchObject({ ok: true, value: { status: 'open', disposition: null } });
  const assignments = await workflow.listApprovalRequestsForSubject(reviewer, { action: riskAction, subjectId: riskId });
  if (!assignments.ok || !assignments.value[0]) throw new Error('Expected a risk disposition request');
  const decision = { requestId: assignments.value[0].id, decision: 'approved' as const, reason: 'Authorize the backup supplier' };
  expect(await workflow.decideApprovalRequest({
    ...lead, now: decidedAt, principal: { ...lead.principal, permissions: ['workflow.approval.decide'] },
  }, decision)).toEqual({ ok: false, error: { code: 'forbidden' } });
  expect(await workflow.decideApprovalRequest(reviewer, decision)).toMatchObject({ ok: true });
  expect(await projects.getProjectRiskForReview(reviewer, { riskId }))
    .toMatchObject({ ok: true, value: { status: 'disposed', disposition: { outcome: 'approved', reasons: [decision.reason] } } });
});
