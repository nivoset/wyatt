import { sql } from 'drizzle-orm';
import type { DatabaseTransaction } from '@wyatt/db';
import type { ExecutionContext, PrincipalId } from '@wyatt/kernel';
import type { ChangeWorkspaceRoleInput, WorkspaceRoleAssignment } from '../contracts.ts';
import type { WorkspaceRoleRepository } from '../application/workspace-roles.ts';
import { workerAccessIsActive } from './postgres-worker-access-separation-repository.ts';

export class PostgresWorkspaceRoleRepository implements WorkspaceRoleRepository {
  constructor(private readonly transaction: DatabaseTransaction) {}

  async lockWorkspaceAdministratorChanges(context: ExecutionContext): Promise<void> {
    const lockKey = JSON.stringify(['access.workspace_role_events', context.organizationId, 'workspace-admin']);
    await this.transaction.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))`);
  }

  async isActive(context: ExecutionContext, principalId: PrincipalId): Promise<boolean> {
    const result = await this.transaction.execute<{ active: boolean }>(sql`
      SELECT ${workerAccessIsActive(context.organizationId, principalId, context.now)} AS active
    `);
    return result.rows[0]?.active === true;
  }

  async ensureInitialAdministrator(context: ExecutionContext): Promise<void> {
    await this.lockWorkspaceAdministratorChanges(context);
    await this.transaction.execute(sql`
      INSERT INTO access.workspace_role_events (
        organization_id, target_principal_id, role_id, action, actor_principal_id, recorded_at
      )
      SELECT ${context.organizationId}::uuid, ${context.principal.id}, 'workspace-admin', 'grant',
        ${context.principal.id}, ${context.now}
      WHERE NOT EXISTS (
        SELECT 1 FROM access.workspace_role_events
        WHERE organization_id = ${context.organizationId}::uuid
          AND target_principal_id = ${context.principal.id} AND role_id = 'workspace-admin'
      )
    `);
  }

  async isWorkspaceAdministrator(context: ExecutionContext, principalId: PrincipalId): Promise<boolean> {
    const result = await this.transaction.execute<{ readonly active: boolean }>(sql`
      SELECT EXISTS (
        SELECT 1 FROM (
          SELECT DISTINCT ON (target_principal_id, role_id) target_principal_id, role_id, action
          FROM access.workspace_role_events
          WHERE organization_id = ${context.organizationId}::uuid
            AND target_principal_id = ${principalId} AND role_id = 'workspace-admin'
          ORDER BY target_principal_id, role_id, event_id DESC
        ) latest
        WHERE latest.action = 'grant'
          AND ${workerAccessIsActive(context.organizationId, sql`latest.target_principal_id`, context.now)}
      ) AS active
    `);
    return result.rows[0]?.active === true;
  }

  async record(context: ExecutionContext, input: ChangeWorkspaceRoleInput, action: 'grant' | 'revoke'): Promise<boolean> {
    // Serialize all role writes with administrator membership changes. This
    // makes the authorization check below authoritative through the write.
    await this.lockWorkspaceAdministratorChanges(context);

    if (!await this.isWorkspaceAdministrator(context, context.principal.id)) return false;

    const latest = await this.transaction.execute<{ readonly action: 'grant' | 'revoke' }>(sql`
      SELECT action FROM access.workspace_role_events
      WHERE organization_id = ${context.organizationId}::uuid
        AND target_principal_id = ${input.targetPrincipalId} AND role_id = ${input.roleId}
      ORDER BY event_id DESC
      LIMIT 1
    `);
    if (latest.rows[0]?.action === action) return true;

    if (input.roleId === 'workspace-admin' && action === 'revoke') {
      const administrators = await this.transaction.execute<{ readonly count: string }>(sql`
        SELECT count(*)::text AS count
        FROM (
          SELECT DISTINCT ON (target_principal_id, role_id)
            target_principal_id, role_id, action
          FROM access.workspace_role_events
          WHERE organization_id = ${context.organizationId}::uuid AND role_id = 'workspace-admin'
          ORDER BY target_principal_id, role_id, event_id DESC
        ) latest
        WHERE latest.action = 'grant'
          AND ${workerAccessIsActive(context.organizationId, sql`latest.target_principal_id`, context.now)}
      `);
      if (Number(administrators.rows[0]?.count ?? '0') <= 1) return false;
    }

    await this.transaction.execute(sql`
      INSERT INTO access.workspace_role_events (
        organization_id, target_principal_id, role_id, action, actor_principal_id, recorded_at
      )
      VALUES (
        ${context.organizationId}::uuid, ${input.targetPrincipalId}, ${input.roleId}, ${action},
        ${context.principal.id}, ${context.now}
      )
    `);
    return true;
  }

  async list(context: ExecutionContext, target?: PrincipalId): Promise<readonly WorkspaceRoleAssignment[]> {
    const result = await this.transaction.execute<{
      targetPrincipalId: PrincipalId;
      roleId: WorkspaceRoleAssignment['roleId'];
      grantedBy: PrincipalId;
      grantedAt: Date | string;
    }>(sql`
      SELECT target_principal_id AS "targetPrincipalId", role_id AS "roleId",
        actor_principal_id AS "grantedBy", recorded_at AS "grantedAt"
      FROM (
        SELECT DISTINCT ON (target_principal_id, role_id)
          target_principal_id, role_id, actor_principal_id, action, recorded_at
        FROM access.workspace_role_events
        WHERE organization_id = ${context.organizationId}::uuid
          ${target === undefined ? sql.empty() : sql`AND target_principal_id = ${target}`}
        ORDER BY target_principal_id, role_id, event_id DESC
      ) AS latest
      WHERE action = 'grant'
      ORDER BY target_principal_id, role_id
    `);
    return result.rows.map(({ grantedAt, ...assignment }) => ({
      ...assignment,
      grantedAt: grantedAt instanceof Date ? grantedAt : new Date(grantedAt),
    }));
  }
}
