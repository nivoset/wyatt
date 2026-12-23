import { sql } from 'drizzle-orm';
import type { DatabaseTransaction } from '@wyatt/db';
import type { ExecutionContext, PrincipalId } from '@wyatt/kernel';
import type { DashboardLayoutRepository, DashboardWidgetId } from '../application/dashboard-layout.ts';

function parseWidgetIds(value: unknown): readonly string[] {
  return Array.isArray(value) && value.every((widgetId) => typeof widgetId === 'string') ? value : [];
}

export class PostgresDashboardLayoutRepository implements DashboardLayoutRepository {
  constructor(private readonly transaction: DatabaseTransaction) {}

  async getWorkspaceDefault(organizationId: ExecutionContext['organizationId']): Promise<readonly string[] | undefined> {
    const result = await this.transaction.execute<{ widgetIds: unknown }>(sql`
      SELECT widget_ids AS "widgetIds"
      FROM access.workspace_dashboard_defaults
      WHERE organization_id = ${organizationId}::uuid
    `);
    return result.rows[0] ? parseWidgetIds(result.rows[0].widgetIds) : undefined;
  }

  async getPersonal(organizationId: ExecutionContext['organizationId'], principalId: PrincipalId): Promise<readonly string[] | undefined> {
    const result = await this.transaction.execute<{ widgetIds: unknown }>(sql`
      SELECT widget_ids AS "widgetIds"
      FROM access.workspace_dashboard_personal_layouts
      WHERE organization_id = ${organizationId}::uuid AND principal_id = ${principalId}
    `);
    return result.rows[0] ? parseWidgetIds(result.rows[0].widgetIds) : undefined;
  }

  async savePersonal(organizationId: ExecutionContext['organizationId'], principalId: PrincipalId, widgetIds: readonly DashboardWidgetId[]): Promise<void> {
    await this.transaction.execute(sql`
      INSERT INTO access.workspace_dashboard_personal_layouts (organization_id, principal_id, widget_ids, updated_at)
      VALUES (${organizationId}::uuid, ${principalId}, ${JSON.stringify(widgetIds)}::jsonb, now())
      ON CONFLICT (organization_id, principal_id)
      DO UPDATE SET widget_ids = EXCLUDED.widget_ids, updated_at = EXCLUDED.updated_at
    `);
  }

  async saveWorkspaceDefault(context: ExecutionContext, widgetIds: readonly DashboardWidgetId[]): Promise<void> {
    const changed = await this.transaction.execute(sql`
      INSERT INTO access.workspace_dashboard_defaults (organization_id, widget_ids, updated_at, updated_by_principal_id)
      VALUES (${context.organizationId}::uuid, ${JSON.stringify(widgetIds)}::jsonb, ${context.now}, ${context.principal.id})
      ON CONFLICT (organization_id)
      DO UPDATE SET widget_ids = EXCLUDED.widget_ids,
        updated_at = EXCLUDED.updated_at,
        updated_by_principal_id = EXCLUDED.updated_by_principal_id
      WHERE access.workspace_dashboard_defaults.widget_ids IS DISTINCT FROM EXCLUDED.widget_ids
      RETURNING organization_id
    `);
    if (changed.rows.length === 0) return;
    // An explicitly empty personal layout resumes inheritance when the shared default changes.
    await this.transaction.execute(sql`SELECT set_config('app.dashboard_default_editor', 'true', true)`);
    await this.transaction.execute(sql`
      DELETE FROM access.workspace_dashboard_personal_layouts
      WHERE organization_id = ${context.organizationId}::uuid AND widget_ids = '[]'::jsonb
    `);
  }
}
