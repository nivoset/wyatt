import { randomUUID } from 'node:crypto';
import { err, ok, type ExecutionContext, type PrincipalId, type Result } from '@wyatt/kernel';

export const CONTRACTOR_REMINDER_SEND_PERMISSION = 'onboarding.contractor.reminder.send';
export const CONTRACTOR_REMINDER_MESSAGE = 'You have outstanding onboarding tasks in Wyatt. Sign in to review your checklist and complete the remaining items.';

export type ContractorReminderCandidate = {
  readonly contractorPrincipalId: PrincipalId;
  readonly onboardingId: string;
  readonly contractorName: string;
  readonly destinationEmail: string;
  readonly outstandingTaskNames: readonly string[];
};
export type ContractorReminderPreview = ContractorReminderCandidate & { readonly message: string; readonly confirmationId: string };
export type ContractorReminderConfirmedEvent = {
  readonly id: string;
  readonly type: 'onboarding.contractor-reminder-confirmed.v1';
  readonly aggregateId: string;
  readonly occurredAt: Date;
  readonly payload: { readonly destinationEmail: string; readonly message: string };
};
export type ContractorReminderOutbox = (event: ContractorReminderConfirmedEvent) => Promise<void>;

export interface ContractorReminderPreviewRepository {
  listCandidates(context: ExecutionContext): Promise<readonly ContractorReminderCandidate[]>;
  findCandidate(context: ExecutionContext, contractorPrincipalId: PrincipalId): Promise<ContractorReminderCandidate | undefined>;
  claimConfirmation(context: ExecutionContext, confirmationId: string, contractorPrincipalId: PrincipalId): Promise<'created' | 'duplicate' | undefined>;
}

function hasPermission(context: ExecutionContext): boolean {
  return context.principal.kind === 'user'
    && context.principal.permissions.includes(CONTRACTOR_REMINDER_SEND_PERMISSION);
}

function principalId(value: unknown): PrincipalId | undefined {
  return typeof value === 'string' && value.trim() === value && value.length > 0 && value.length <= 255
    && !/[\u0000-\u001f\u007f]/.test(value) ? value as PrincipalId : undefined;
}

export async function listContractorReminderCandidates(
  context: ExecutionContext,
  repository: ContractorReminderPreviewRepository,
): Promise<Result<readonly ContractorReminderCandidate[]>> {
  if (!hasPermission(context)) return err({ code: 'forbidden' });
  return ok(await repository.listCandidates(context));
}

export async function prepareContractorReminder(
  context: ExecutionContext,
  input: unknown,
  repository: ContractorReminderPreviewRepository,
): Promise<Result<ContractorReminderPreview>> {
  if (!hasPermission(context)) return err({ code: 'forbidden' });
  if (!input || typeof input !== 'object' || Array.isArray(input)) return err({ code: 'invalid_input' });
  const target = principalId((input as Record<string, unknown>).contractorPrincipalId);
  if (!target) return err({ code: 'invalid_input' });
  const candidate = await repository.findCandidate(context, target);
  return candidate ? ok({ ...candidate, message: CONTRACTOR_REMINDER_MESSAGE, confirmationId: randomUUID() }) : err({ code: 'not_found' });
}

export async function confirmContractorReminder(
  context: ExecutionContext,
  input: unknown,
  repository: ContractorReminderPreviewRepository,
  outbox: ContractorReminderOutbox,
): Promise<Result<{ readonly queued: true; readonly duplicate: boolean }>> {
  if (!hasPermission(context)) return err({ code: 'forbidden' });
  if (!input || typeof input !== 'object' || Array.isArray(input)) return err({ code: 'invalid_input' });
  const data = input as Record<string, unknown>;
  if (Object.keys(data).length !== 2) return err({ code: 'invalid_input' });
  const target = principalId(data.contractorPrincipalId);
  const confirmationId = typeof data.confirmationId === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(data.confirmationId)
    ? data.confirmationId : undefined;
  if (!target || !confirmationId) return err({ code: 'invalid_input' });

  // Re-read the invitation, membership, pending onboarding and outstanding
  // assignment at confirmation time. A preview never authorizes a later send.
  const candidate = await repository.findCandidate(context, target);
  if (!candidate) return err({ code: 'not_found' });
  const claim = await repository.claimConfirmation(context, confirmationId, target);
  if (!claim) return err({ code: 'conflict' });
  if (claim === 'duplicate') return ok({ queued: true, duplicate: true });

  await outbox({
    id: randomUUID(),
    type: 'onboarding.contractor-reminder-confirmed.v1',
    aggregateId: candidate.onboardingId,
    occurredAt: context.now,
    payload: { destinationEmail: candidate.destinationEmail, message: CONTRACTOR_REMINDER_MESSAGE },
  });
  return ok({ queued: true, duplicate: false });
}
