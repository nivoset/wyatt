import { err, ok, type ExecutionContext, type PrincipalId, type Result } from '@wyatt/kernel';

export const CONTRACTOR_REMINDER_PREPARE_PERMISSION = 'onboarding.contractor.reminder.prepare';
export const CONTRACTOR_REMINDER_MESSAGE = 'You have outstanding onboarding tasks in Wyatt. Sign in to review your checklist and complete the remaining items.';

export type ContractorReminderCandidate = {
  readonly contractorPrincipalId: PrincipalId;
  readonly contractorName: string;
  readonly destinationEmail: string;
  readonly outstandingTaskNames: readonly string[];
};
export type ContractorReminderPreview = ContractorReminderCandidate & { readonly message: string };

export interface ContractorReminderPreviewRepository {
  listCandidates(context: ExecutionContext): Promise<readonly ContractorReminderCandidate[]>;
  findCandidate(context: ExecutionContext, contractorPrincipalId: PrincipalId): Promise<ContractorReminderCandidate | undefined>;
}

function hasPermission(context: ExecutionContext): boolean {
  return context.principal.kind === 'user'
    && context.principal.permissions.includes(CONTRACTOR_REMINDER_PREPARE_PERMISSION);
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
  return candidate ? ok({ ...candidate, message: CONTRACTOR_REMINDER_MESSAGE }) : err({ code: 'not_found' });
}
