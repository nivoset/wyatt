import { err, ok, type ExecutionContext } from '@wyatt/kernel';
import { fields, readCalendarDate, readId, readNonNegativeInteger, readText, readTextList } from './input.ts';
import { PROJECT_BUDGET_EXCEPTION_ACTION, type ProjectPlansRepository, type ProjectPlanApproval, type BudgetExceptionReview, type ProjectMilestoneInput, type ProjectMilestoneReview } from './project-plan-contracts.ts';

export async function requestBudgetException(context: ExecutionContext, input: unknown, repository: ProjectPlansRepository, workflow: ProjectPlanApproval) {
  if (context.principal.kind !== 'user' || !context.principal.permissions.includes('projects.plan.submit')) return err({ code: 'forbidden' });
  const data = fields(input);
  const planId = readId(data.planId);
  const exceptionId = readId(data.exceptionId);
  const forecastAmountMinor = readNonNegativeInteger(data.forecastAmountMinor);
  const proposedAmountMinor = readNonNegativeInteger(data.proposedAmountMinor);
  const effectiveDate = readCalendarDate(data.effectiveDate);
  if (!planId || !exceptionId || forecastAmountMinor === undefined || proposedAmountMinor === undefined || !effectiveDate) {
    return err({ code: 'invalid_input' });
  }

  const plan = await repository.read(context, planId);
  if (!plan) return err({ code: 'not_found' });
  if (plan.ownerPrincipalId !== context.principal.id) return err({ code: 'forbidden' });
  const { amountMinor: baselineAmountMinor, currency } = plan.costEstimate;
  if (plan.status !== 'approved' || forecastAmountMinor <= baselineAmountMinor || proposedAmountMinor <= baselineAmountMinor) {
    return err({ code: 'conflict' });
  }

  const approval = { action: PROJECT_BUDGET_EXCEPTION_ACTION, subjectId: exceptionId };
  const gate = fields(await workflow.approvalGate?.(approval));
  if (gate.configured !== true || !workflow.workflowApprovalRequest) {
    return err({ code: 'conflict', details: { reason: 'approval_policy_missing' } });
  }
  const result = await repository.requestBudgetException(context, {
    planId, exceptionId, forecastAmountMinor, proposedAmountMinor, effectiveDate, baselineAmountMinor, currency,
  });
  if (result === 'conflict') return err({ code: 'conflict' });
  if (result === 'created') await workflow.workflowApprovalRequest(approval);
  return ok(true as const);
}

export async function getBudgetException(context: ExecutionContext, input: unknown, repository: ProjectPlansRepository, workflow: ProjectPlanApproval) {
  const { principal } = context;
  const canReview = principal.permissions.includes('projects.plan.review');
  if (principal.kind !== 'user' || (!canReview && !principal.permissions.includes('projects.plan.submit'))) return err({ code: 'forbidden' });
  const exceptionId = readId(fields(input).exceptionId);
  if (!exceptionId) return err({ code: 'invalid_input' });
  const exception = await repository.readBudgetException(context, exceptionId);
  if (!exception) return err({ code: 'not_found' });
  if (!canReview && (await repository.read(context, exception.planId))?.ownerPrincipalId !== principal.id) return err({ code: 'forbidden' });

  const gate = fields(await workflow.approvalGate?.({ action: PROJECT_BUDGET_EXCEPTION_ACTION, subjectId: exceptionId, asOf: context.now }));
  const decision = gate.status === 'approved' || gate.status === 'rejected' ? gate.status : 'pending';
  const approvedAmountMinor = decision === 'approved' ? exception.proposedAmountMinor : null;
  const review: BudgetExceptionReview = {
    ...exception,
    decision,
    rationale: decision === 'pending' ? [] : readTextList(gate.reasons) ?? [],
    approvedAmountMinor,
    effectiveFundingAmountMinor: exception.effectiveDate <= context.now.toISOString().slice(0, 10) ? approvedAmountMinor : null,
  };
  return ok(review);
}

function readMilestoneReference(data: Record<string, unknown>): ProjectMilestoneInput | undefined {
  const planId = readId(data.planId);
  const milestoneIndex = readNonNegativeInteger(data.milestoneIndex);
  return planId && milestoneIndex !== undefined ? { planId, milestoneIndex } : undefined;
}

export async function recordMilestoneProgress(context: ExecutionContext, input: unknown, repository: ProjectPlansRepository) {
  if (context.principal.kind !== 'user' || !context.principal.permissions.includes('projects.plan.submit')) return err({ code: 'forbidden' });
  const data = fields(input);
  const reference = readMilestoneReference(data);
  const ownerPrincipalId = readId(data.ownerPrincipalId);
  const forecastDate = readCalendarDate(data.forecastDate);
  const { completed } = data;
  if (!reference || !ownerPrincipalId || !forecastDate || typeof completed !== 'boolean') return err({ code: 'invalid_input' });

  const plan = await repository.read(context, reference.planId);
  if (!plan) return err({ code: 'not_found' });
  if (plan.ownerPrincipalId !== context.principal.id) return err({ code: 'forbidden' });
  if (plan.status !== 'approved') return err({ code: 'conflict' });
  if (!plan.milestones[reference.milestoneIndex]) return err({ code: 'not_found' });
  const recorded = await repository.recordMilestoneProgress(context, { ...reference, ownerPrincipalId, forecastDate, completed });
  return recorded ? ok(true as const) : err({ code: 'conflict' });
}

export async function getMilestoneReview(context: ExecutionContext, input: unknown, repository: ProjectPlansRepository) {
  const { principal } = context;
  const canReview = principal.permissions.includes('projects.plan.review');
  if (principal.kind !== 'user' || (!canReview && !principal.permissions.includes('projects.plan.submit'))) return err({ code: 'forbidden' });
  const reference = readMilestoneReference(fields(input));
  if (!reference) return err({ code: 'invalid_input' });

  const plan = await repository.read(context, reference.planId);
  if (!plan) return err({ code: 'not_found' });
  if (!canReview && plan.ownerPrincipalId !== principal.id) return err({ code: 'forbidden' });
  const milestone = plan.milestones[reference.milestoneIndex];
  if (plan.status !== 'approved' || !milestone) return err({ code: 'not_found' });

  const progress = await repository.readMilestoneProgress(context, reference);
  const isPastTarget = milestone.targetDate < context.now.toISOString().slice(0, 10);
  const review: ProjectMilestoneReview = {
    ...reference,
    ...milestone,
    ownerPrincipalId: progress?.ownerPrincipalId ?? plan.ownerPrincipalId,
    forecastDate: progress?.forecastDate ?? null,
    status: progress?.completed ? 'completed' : isPastTarget ? 'late' : 'incomplete',
    progressRecordedAt: progress?.recordedAt ?? null,
  };
  return ok(review);
}

