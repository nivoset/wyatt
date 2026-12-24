import { err, ok, type ExecutionContext, type Result } from '@wyatt/kernel';

export const dashboardWidgetPermissions = {
  'my-work-profile': undefined,
  'my-time-off': 'timekeeping.time_away.read.own',
  'equipment-review-queue': 'procurement.request.read_assigned',
  'employee-evidence-review': 'onboarding.employee.evidence.review',
  'team-time-off-review': 'timekeeping.time_away.assigned.decide',
  'contractor-work': undefined,
} as const;

export type DashboardWidgetId = keyof typeof dashboardWidgetPermissions;

export interface DashboardLayoutRepository {
  getWorkspaceDefault(organizationId: ExecutionContext['organizationId']): Promise<readonly string[] | undefined>;
  getPersonal(organizationId: ExecutionContext['organizationId'], principalId: ExecutionContext['principal']['id']): Promise<readonly string[] | undefined>;
  savePersonal(organizationId: ExecutionContext['organizationId'], principalId: ExecutionContext['principal']['id'], widgetIds: readonly DashboardWidgetId[]): Promise<void>;
  saveWorkspaceDefault(context: ExecutionContext, widgetIds: readonly DashboardWidgetId[]): Promise<void>;
}

export interface DashboardLayout {
  readonly widgetIds: readonly DashboardWidgetId[];
  readonly personalized: boolean;
  readonly configured: boolean;
}

function isVerifiedUser(context: ExecutionContext): boolean {
  return context.principal.kind === 'user' && Boolean(context.principal.verifiedContactEmail?.trim());
}

function isWidgetId(value: string): value is DashboardWidgetId {
  return Object.hasOwn(dashboardWidgetPermissions, value);
}

function canView(context: ExecutionContext, widgetId: DashboardWidgetId): boolean {
  const permission = dashboardWidgetPermissions[widgetId];
  return permission === undefined || context.principal.permissions.includes(permission);
}

function parseLayout(input: unknown, allowEmpty: boolean): readonly DashboardWidgetId[] | undefined {
  if (typeof input !== 'object' || input === null || Array.isArray(input) || Object.keys(input).length !== 1) return undefined;
  const widgetIds = (input as Record<string, unknown>).widgetIds;
  if (!Array.isArray(widgetIds) || (!allowEmpty && widgetIds.length === 0) || !widgetIds.every((id) => typeof id === 'string' && isWidgetId(id))) return undefined;
  if (new Set(widgetIds).size !== widgetIds.length) return undefined;
  return widgetIds as DashboardWidgetId[];
}

export function createDashboardLayoutOperations(
  repository: DashboardLayoutRepository,
  canManageWorkspaceDefault: (context: ExecutionContext) => Promise<boolean> = async () => false,
) {
  async function getMyLayout(context: ExecutionContext, input: unknown): Promise<Result<DashboardLayout>> {
    if (!isVerifiedUser(context)) return err({ code: 'forbidden' });
    if (typeof input !== 'object' || input === null || Array.isArray(input) || Object.keys(input).length !== 0) return err({ code: 'invalid_input' });
    const personal = await repository.getPersonal(context.organizationId, context.principal.id);
    const sharedDefault = personal === undefined ? await repository.getWorkspaceDefault(context.organizationId) : undefined;
    const configured = personal ?? sharedDefault;
    const visible = (configured ?? []).filter((widgetId): widgetId is DashboardWidgetId => isWidgetId(widgetId) && canView(context, widgetId));
    return ok({ widgetIds: visible, personalized: personal !== undefined, configured: configured !== undefined });
  }

  async function saveMyLayout(context: ExecutionContext, input: unknown): Promise<Result<true>> {
    if (!isVerifiedUser(context)) return err({ code: 'forbidden' });
    const widgetIds = parseLayout(input, true);
    if (!widgetIds) return err({ code: 'invalid_input' });
    if (!widgetIds.every((widgetId) => canView(context, widgetId))) return err({ code: 'forbidden' });
    await repository.savePersonal(context.organizationId, context.principal.id, widgetIds);
    return ok(true);
  }

  async function setWorkspaceDefault(context: ExecutionContext, input: unknown): Promise<Result<true>> {
    if (!isVerifiedUser(context) || !(await canManageWorkspaceDefault(context))) return err({ code: 'forbidden' });
    const widgetIds = parseLayout(input, true);
    if (!widgetIds) return err({ code: 'invalid_input' });
    await repository.saveWorkspaceDefault(context, widgetIds);
    return ok(true);
  }

  return { getMyLayout, saveMyLayout, setWorkspaceDefault };
}
