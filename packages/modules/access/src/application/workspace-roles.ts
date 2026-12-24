import { err, ok, type ExecutionContext, type PrincipalId, type Result } from '@wyatt/kernel';
import {
  workspaceRolePermissions,
  type ChangeWorkspaceRoleInput,
  type WorkspaceRoleAssignment,
  type WorkspaceRoleId,
} from '../contracts.ts';

export interface WorkspaceRoleAuthority {
  isInitialAdministrator(context: ExecutionContext, transaction: unknown): Promise<boolean>;
  isLinkedEmployee(context: ExecutionContext, target: PrincipalId, transaction: unknown): Promise<boolean>;
}

export interface WorkspaceRoleRepository {
  isActive(context: ExecutionContext, principalId: PrincipalId): Promise<boolean>;
  ensureInitialAdministrator(context: ExecutionContext): Promise<void>;
  isWorkspaceAdministrator(context: ExecutionContext, principalId: PrincipalId): Promise<boolean>;
  record(context: ExecutionContext, input: ChangeWorkspaceRoleInput, action: 'grant' | 'revoke'): Promise<boolean>;
  list(context: ExecutionContext, target?: PrincipalId): Promise<readonly WorkspaceRoleAssignment[]>;
}

function isVerifiedUser(context: ExecutionContext): boolean {
  return context.principal.kind === 'user' && Boolean(context.principal.verifiedContactEmail?.trim());
}

function isEmptyInput(input: unknown): boolean {
  return typeof input === 'object' && input !== null && !Array.isArray(input) && Object.keys(input).length === 0;
}

function parseChange(input: unknown): ChangeWorkspaceRoleInput | undefined {
  if (typeof input !== 'object' || input === null || Array.isArray(input) || Object.keys(input).length !== 2) return undefined;
  const { targetPrincipalId, roleId } = input as Record<string, unknown>;
  if (
    typeof targetPrincipalId !== 'string' || !targetPrincipalId.trim() || targetPrincipalId.length > 255
    || targetPrincipalId !== targetPrincipalId.trim() || /[\u0000-\u001f\u007f]/.test(targetPrincipalId)
    || typeof roleId !== 'string' || !Object.hasOwn(workspaceRolePermissions, roleId)
  ) return undefined;
  return { targetPrincipalId: targetPrincipalId as PrincipalId, roleId: roleId as WorkspaceRoleId };
}

export function createWorkspaceRoleOperations(authority: WorkspaceRoleAuthority | undefined) {
  async function isWorkspaceAdministrator(
    context: ExecutionContext,
    repository: WorkspaceRoleRepository,
    transaction: unknown,
  ): Promise<boolean> {
    if (!authority || !isVerifiedUser(context)) return false;
    if (await authority.isInitialAdministrator(context, transaction)) {
      await repository.ensureInitialAdministrator(context);
    }
    return await repository.isActive(context, context.principal.id)
      && await repository.isWorkspaceAdministrator(context, context.principal.id);
  }

  async function canManage(context: ExecutionContext, repository: WorkspaceRoleRepository, transaction: unknown): Promise<boolean> {
    return isWorkspaceAdministrator(context, repository, transaction);
  }

  async function change(
    context: ExecutionContext,
    input: unknown,
    action: 'grant' | 'revoke',
    repository: WorkspaceRoleRepository,
    transaction: unknown,
  ): Promise<Result<true>> {
    if (!(await canManage(context, repository, transaction))) return err({ code: 'forbidden' });
    const assignment = parseChange(input);
    if (!assignment) return err({ code: 'invalid_input' });
    if (assignment.targetPrincipalId === context.principal.id && !(assignment.roleId === 'workspace-admin' && action === 'revoke')) {
      return err({ code: 'forbidden' });
    }
    if (action === 'grant' && (
      !authority || !(await authority.isLinkedEmployee(context, assignment.targetPrincipalId, transaction))
      || !(await repository.isActive(context, assignment.targetPrincipalId))
    )) return err({ code: 'not_found' });
    const recorded = await repository.record(context, assignment, action);
    if (!recorded) return err({ code: 'forbidden' });
    return ok(true);
  }

  async function list(
    context: ExecutionContext,
    input: unknown,
    repository: WorkspaceRoleRepository,
    transaction: unknown,
  ): Promise<Result<readonly WorkspaceRoleAssignment[]>> {
    if (!(await canManage(context, repository, transaction))) return err({ code: 'forbidden' });
    if (!isEmptyInput(input)) return err({ code: 'invalid_input' });
    return ok(await repository.list(context));
  }

  async function resolveOwn(
    context: ExecutionContext,
    input: unknown,
    repository: WorkspaceRoleRepository,
    transaction: unknown,
  ): Promise<Result<readonly string[]>> {
    if (!isVerifiedUser(context)) return err({ code: 'forbidden' });
    if (!isEmptyInput(input)) return err({ code: 'invalid_input' });
    if (!authority) return ok([]);
    if (await authority.isInitialAdministrator(context, transaction)) await repository.ensureInitialAdministrator(context);
    if (!(await repository.isActive(context, context.principal.id))) return ok([]);
    const administrator = await repository.isWorkspaceAdministrator(context, context.principal.id);
    const linkedEmployee = await authority.isLinkedEmployee(context, context.principal.id, transaction);
    if (!administrator && !linkedEmployee) return ok([]);
    const assignments = await repository.list(context, context.principal.id);
    return ok([...new Set(assignments.flatMap(({ roleId }) =>
      roleId === 'workspace-admin' || linkedEmployee ? workspaceRolePermissions[roleId] : [],
    ))]);
  }

  return { change, list, resolveOwn, isWorkspaceAdministrator };
}
