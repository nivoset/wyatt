import { err, ok, type ExecutionContext } from '@wyatt/kernel';
import { fields, readId, readNonNegativeInteger, readText, readTextList } from './input.ts';
import { type ProjectPlansRepository, type ProjectPlan, type CloseoutDisposition, type ProjectDeliverableAcceptanceReference, type AcceptProjectDeliverableInput, type RecordIncompleteProjectDeliverableAcceptanceInput, type ProjectDeliverableAcceptanceReview, type CloseProjectInput, type CloseoutRecord, type ProjectCloseoutReview } from './project-plan-contracts.ts';

function readCloseoutDispositions(value: unknown): CloseoutDisposition[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const entries = value.map((entry) => {
    const data = fields(entry);
    const item = readText(data.item);
    const ownerPrincipalId = readId(data.ownerPrincipalId);
    const disposition = readText(data.disposition);
    return item && ownerPrincipalId && disposition ? { item, ownerPrincipalId, disposition } : undefined;
  });
  return entries.every((entry): entry is CloseoutDisposition => entry !== undefined) ? entries : undefined;
}

async function missingDeliverables(context: ExecutionContext, plan: ProjectPlan, repository: ProjectPlansRepository) {
  const accepted = new Set(await repository.listAcceptedDeliverables(context, plan.planId));
  return plan.deliverables.map((_, index) => index).filter((index) => !accepted.has(index));
}

function readDeliverableAcceptanceReference(
  data: ReturnType<typeof fields>,
): ProjectDeliverableAcceptanceReference | undefined {
  const planId = readId(data.planId);
  const deliverableIndex = readNonNegativeInteger(data.deliverableIndex);
  return planId && deliverableIndex !== undefined ? { planId, deliverableIndex } : undefined;
}

export async function acceptProjectDeliverable(context: ExecutionContext, input: unknown, repository: ProjectPlansRepository) {
  if (context.principal.kind !== 'user' || !context.principal.permissions.includes('projects.deliverable.accept')) return err({ code: 'forbidden' });
  const data = fields(input);
  const reference = readDeliverableAcceptanceReference(data);
  const evidence = readText(data.evidence);
  if (!reference || !evidence) return err({ code: 'invalid_input' });

  const plan = await repository.read(context, reference.planId);
  if (plan?.status !== 'approved' || !plan.deliverables[reference.deliverableIndex]) return err({ code: 'not_found' });

  const accepted = await repository.acceptDeliverable(context, { ...reference, evidence });
  return accepted ? ok(true as const) : err({ code: 'conflict' });
}

export async function recordIncompleteProjectDeliverableAcceptance(
  context: ExecutionContext, input: unknown, repository: ProjectPlansRepository,
) {
  if (context.principal.kind !== 'user'
    || !context.principal.permissions.includes('projects.deliverable.accept')) {
    return err({ code: 'forbidden' });
  }
  const data = fields(input);
  const reference = readDeliverableAcceptanceReference(data);
  const unmetCriterion = readText(data.unmetCriterion);
  if (!reference || !unmetCriterion) return err({ code: 'invalid_input' });

  const plan = await repository.read(context, reference.planId);
  if (plan?.status !== 'approved' || !plan.deliverables[reference.deliverableIndex]) return err({ code: 'not_found' });
  const recorded = await repository.recordIncompleteAcceptance(context, { ...reference, unmetCriterion });
  return recorded ? ok(true as const) : err({ code: 'conflict' });
}

export async function getProjectDeliverableAcceptanceReview(
  context: ExecutionContext, input: unknown, repository: ProjectPlansRepository,
) {
  const { principal } = context;
  const canReview = principal.permissions.includes('projects.plan.review');
  if (principal.kind !== 'user'
    || (!canReview && !principal.permissions.includes('projects.plan.submit'))) return err({ code: 'forbidden' });
  const data = fields(input);
  const reference = readDeliverableAcceptanceReference(data);
  if (!reference) return err({ code: 'invalid_input' });

  const plan = await repository.read(context, reference.planId);
  if (!plan) return err({ code: 'not_found' });
  if (!canReview && plan.ownerPrincipalId !== principal.id) return err({ code: 'forbidden' });
  if (plan.status !== 'approved' || !plan.deliverables[reference.deliverableIndex]) return err({ code: 'not_found' });
  const review = await repository.readAcceptanceReview(context, reference);
  return review ? ok(review) : err({ code: 'not_found' });
}

export async function closeProject(context: ExecutionContext, input: unknown, repository: ProjectPlansRepository) {
  if (context.principal.kind !== 'user' || !context.principal.permissions.includes('projects.plan.submit')) return err({ code: 'forbidden' });
  const data = fields(input);
  const planId = readId(data.planId);
  const outcome = readText(data.outcome);
  const finalCostAmountMinor = readNonNegativeInteger(data.finalCostAmountMinor);
  const unresolvedRisks = readCloseoutDispositions(data.unresolvedRisks);
  const handoffs = readCloseoutDispositions(data.handoffs);
  if (!planId || !outcome || finalCostAmountMinor === undefined || !unresolvedRisks || !handoffs) return err({ code: 'invalid_input' });

  const plan = await repository.read(context, planId);
  if (!plan) return err({ code: 'not_found' });
  if (plan.ownerPrincipalId !== context.principal.id) return err({ code: 'forbidden' });
  if (plan.status !== 'approved') return err({ code: 'conflict' });
  const missingDeliverableIndexes = await missingDeliverables(context, plan, repository);
  if (missingDeliverableIndexes.length) return err({ code: 'conflict', details: { missingDeliverableIndexes } });

  const closed = await repository.closeProject(context, {
    planId, outcome, finalCostAmountMinor, currency: plan.costEstimate.currency, unresolvedRisks, handoffs,
  });
  return closed ? ok(true as const) : err({ code: 'conflict' });
}

export async function getProjectCloseout(context: ExecutionContext, input: unknown, repository: ProjectPlansRepository) {
  const { principal } = context;
  const canReview = principal.permissions.includes('projects.plan.review');
  if (principal.kind !== 'user' || (!canReview && !principal.permissions.includes('projects.plan.submit'))) return err({ code: 'forbidden' });
  const planId = readId(fields(input).planId);
  if (!planId) return err({ code: 'invalid_input' });

  const plan = await repository.read(context, planId);
  if (!plan) return err({ code: 'not_found' });
  if (!canReview && plan.ownerPrincipalId !== principal.id) return err({ code: 'forbidden' });
  const record = await repository.readCloseout(context, planId);
  const review: ProjectCloseoutReview = record
    ? { status: 'complete', missingDeliverableIndexes: [], record }
    : { status: 'open', missingDeliverableIndexes: await missingDeliverables(context, plan, repository), record: null };
  return ok(review);
}
