import { err, ok, type ExecutionContext } from '@wyatt/kernel';
import { fields, readId, readNonNegativeInteger, readText, readTextList } from './input.ts';
import { PROJECT_RISK_DISPOSITION_ACTION, PROJECT_SCOPE_CHANGE_REVIEW_ACTION, type ProjectPlansRepository, type ProjectPlanApproval, type ProjectRiskReview } from './project-plan-contracts.ts';

export async function proposeScopeChange(context: ExecutionContext, input: unknown, repository: ProjectPlansRepository, workflow: ProjectPlanApproval) {
  if (context.principal.kind !== 'user' || !context.principal.permissions.includes('projects.plan.submit')) return err({ code: 'forbidden' });
  const data = fields(input);
  const planId = readId(data.planId);
  const changeId = readId(data.changeId);
  const deliverable = readText(data.deliverable);
  const impact = fields(data.impacts);
  const schedule = readText(impact.schedule);
  const capacity = readText(impact.capacity);
  const cost = readText(impact.cost);
  const risk = readText(impact.risk);
  const acceptance = readText(impact.acceptance);
  if (!planId || !changeId || !deliverable || !schedule || !capacity || !cost || !risk || !acceptance) return err({ code: 'invalid_input' });

  const baseline = await repository.read(context, planId);
  if (!baseline) return err({ code: 'not_found' });
  if (baseline.ownerPrincipalId !== context.principal.id) return err({ code: 'forbidden' });
  if (baseline.status !== 'approved' || baseline.deliverables.includes(deliverable)) return err({ code: 'conflict' });

  const review = { action: PROJECT_SCOPE_CHANGE_REVIEW_ACTION, subjectId: changeId };
  const gate = fields(await workflow.approvalGate?.(review));
  if (gate.configured !== true || !workflow.workflowApprovalRequest) {
    return err({ code: 'conflict', details: { reason: 'approval_policy_missing' } });
  }
  const result = await repository.proposeChange(context, {
    changeId, planId, deliverable, impacts: { schedule, capacity, cost, risk, acceptance },
  });
  if (result === 'conflict') return err({ code: 'conflict' });
  if (result === 'created') await workflow.workflowApprovalRequest(review);
  return ok(true as const);
}

export async function getScopeChangeForReview(context: ExecutionContext, input: unknown, repository: ProjectPlansRepository) {
  if (context.principal.kind !== 'user' || !context.principal.permissions.includes('projects.plan.review')) return err({ code: 'forbidden' });
  const changeId = readId(fields(input).changeId);
  if (!changeId) return err({ code: 'invalid_input' });

  const change = await repository.readChange(context, changeId);
  return change ? ok(change) : err({ code: 'not_found' });
}

export async function recordProjectRisk(context: ExecutionContext, input: unknown, repository: ProjectPlansRepository) {
  if (context.principal.kind !== 'user' || !context.principal.permissions.includes('projects.plan.submit')) return err({ code: 'forbidden' });
  const data = fields(input);
  const planId = readId(data.planId);
  const riskId = readId(data.riskId);
  const risk = readText(data.risk);
  const impact = readText(data.impact);
  const ownerPrincipalId = readText(data.ownerPrincipalId);
  const requestedDecision = readText(data.requestedDecision);
  const exposure = readNonNegativeInteger(data.exposure);
  const tolerance = readNonNegativeInteger(data.tolerance);
  const leadAuthority = readNonNegativeInteger(data.leadAuthority);
  if (!planId || !riskId || !risk || !impact || !ownerPrincipalId || !requestedDecision
    || exposure === undefined || tolerance === undefined || leadAuthority === undefined) {
    return err({ code: 'invalid_input' });
  }

  const plan = await repository.read(context, planId);
  if (!plan) return err({ code: 'not_found' });
  if (plan.ownerPrincipalId !== context.principal.id) return err({ code: 'forbidden' });
  const recorded = await repository.recordRisk(context, {
    planId, riskId, risk, impact, ownerPrincipalId, requestedDecision, exposure, tolerance, leadAuthority,
  });
  return recorded ? ok(true as const) : err({ code: 'conflict' });
}

export async function escalateProjectRisk(context: ExecutionContext, input: unknown, repository: ProjectPlansRepository, workflow: ProjectPlanApproval) {
  if (context.principal.kind !== 'user' || !context.principal.permissions.includes('projects.plan.submit')) return err({ code: 'forbidden' });
  const riskId = readId(fields(input).riskId);
  if (!riskId) return err({ code: 'invalid_input' });
  const risk = await repository.readRisk(context, riskId);
  if (!risk) return err({ code: 'not_found' });
  const plan = await repository.read(context, risk.planId);
  if (plan?.ownerPrincipalId !== context.principal.id) return err({ code: 'forbidden' });
  if (risk.exposure <= risk.tolerance && risk.exposure <= risk.leadAuthority) return err({ code: 'conflict' });
  if (risk.escalatedAt) return risk.escalatedAt <= context.now ? ok(true as const) : err({ code: 'conflict' });

  const review = { action: PROJECT_RISK_DISPOSITION_ACTION, subjectId: riskId };
  const gate = fields(await workflow.approvalGate?.(review));
  if (gate.configured !== true || !workflow.workflowApprovalRequest) {
    return err({ code: 'conflict', details: { reason: 'approval_policy_missing' } });
  }
  if (await repository.markRiskEscalated(context, riskId)) await workflow.workflowApprovalRequest(review);
  return ok(true as const);
}

export async function getProjectRiskForReview(context: ExecutionContext, input: unknown, repository: ProjectPlansRepository, workflow: ProjectPlanApproval) {
  if (context.principal.kind !== 'user' || !context.principal.permissions.includes('projects.plan.review')) return err({ code: 'forbidden' });
  const riskId = readId(fields(input).riskId);
  if (!riskId) return err({ code: 'invalid_input' });
  const risk = await repository.readRisk(context, riskId);
  if (!risk?.escalatedAt || risk.escalatedAt > context.now) return err({ code: 'not_found' });
  const gate = fields(await workflow.approvalGate?.({ action: PROJECT_RISK_DISPOSITION_ACTION, subjectId: riskId }));
  const outcome = gate.status;
  const reasons = readTextList(gate.reasons);
  const review: ProjectRiskReview = (outcome === 'approved' || outcome === 'rejected') && reasons
    ? { ...risk, status: 'disposed', disposition: { outcome, reasons } }
    : { ...risk, status: 'open', disposition: null };
  return ok(review);
}

