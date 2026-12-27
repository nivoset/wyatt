import { randomUUID } from 'node:crypto';
import type { ExecutionContext } from '@wyatt/kernel';
import type { DashboardAcceptanceScenario } from '../../support/dashboard-acceptance';

export async function createManagerContext(
  dashboardAcceptanceScenario: DashboardAcceptanceScenario,
): Promise<ExecutionContext> {
  const owner = dashboardAcceptanceScenario.owner;
  const wyatt = dashboardAcceptanceScenario.wyatt;
  if (!owner || !wyatt) throw new Error('Provision a workspace before creating a synthetic manager');
  const email = `leave-manager-${randomUUID()}@wyatt.test`;
  await dashboardAcceptanceScenario.seedLinkedRoleMember(email);
  const granted = await wyatt.modules.access.grantWorkspaceRole(owner, {
    targetPrincipalId: dashboardAcceptanceScenario.roleMemberPrincipalId(email)!,
    roleId: 'line-manager',
  });
  if (!granted.ok) throw new Error(`Could not grant the synthetic manager role (${granted.error.code})`);
  const context = dashboardAcceptanceScenario.roleMemberContext(email);
  const permissions = await wyatt.modules.access.getOwnWorkspacePermissions(context, {});
  if (!permissions.ok) throw new Error(`Could not resolve synthetic manager permissions (${permissions.error.code})`);
  return { ...context, principal: { ...context.principal, permissions: permissions.value } };
}
