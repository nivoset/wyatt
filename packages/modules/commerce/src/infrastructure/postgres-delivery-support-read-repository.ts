import { sql } from 'drizzle-orm';
import type { DatabaseTransaction } from '@wyatt/db';
import type { ExecutionContext } from '@wyatt/kernel';
import type { DeliverySupportRepository, DeliverySupportRequest, DeliverySupportResolution } from '../application/delivery-support.ts';

export class PostgresDeliverySupportReadRepository {
  constructor(protected readonly transaction: DatabaseTransaction) {}

  async readOwnResolution(context: ExecutionContext, requestReference: string): Promise<DeliverySupportResolution | undefined> {
    const result = await this.transaction.execute<
      Omit<DeliverySupportResolution, 'status' | 'resolvedAt' | 'closedAt' | 'retainUntil'> & {
        resolvedAt: string | Date; closedAt: string | Date | null; retainUntil: string | Date | null;
      }
    >(sql`
      SELECT request.id AS "requestReference", request.order_id AS "orderReference", request.message,
        resolution.resolution, resolution.resolved_at AS "resolvedAt",
        closure.closed_at AS "closedAt", closure.retain_until AS "retainUntil"
      FROM commerce.delivery_support_requests request
      JOIN commerce.delivery_support_resolutions resolution
        ON (resolution.organization_id, resolution.request_id) = (request.organization_id, request.id)
        AND resolution.resolved_at <= ${context.now}
      LEFT JOIN commerce.delivery_support_closures closure
        ON (closure.organization_id, closure.request_id) = (request.organization_id, request.id)
        AND closure.closed_at <= ${context.now}
      WHERE request.organization_id = ${context.organizationId} AND request.id = ${requestReference}
        AND request.submitted_by = ${context.principal.id}
    `);
    const row = result.rows[0];
    if (row) return {
      ...row, status: row.closedAt ? 'closed' : 'resolved', resolvedAt: new Date(row.resolvedAt),
      closedAt: row.closedAt ? new Date(row.closedAt) : null, retainUntil: row.retainUntil ? new Date(row.retainUntil) : null,
    };
  }

  protected async lockRequestLifecycle(context: ExecutionContext, requestReference: string) {
    // Serialize resolution and escalation of the same request without write access to its intake record.
    const key = `commerce.delivery_support:${context.organizationId}:${requestReference}`;
    await this.transaction.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))`);
  }

  async readAssigned(context: ExecutionContext, requestReference: string): Promise<DeliverySupportRequest | undefined> {
    const result = await this.transaction.execute<
      Omit<DeliverySupportRequest, 'submittedAt'> & { submittedAt: string | Date }
    >(sql`
      SELECT request.id AS "requestReference", request.order_id AS "orderReference",
        request.message, request.submitted_at AS "submittedAt",
        CASE WHEN closure.request_id IS NOT NULL THEN 'closed'
             WHEN resolution.request_id IS NOT NULL THEN 'resolved'
             WHEN escalation.request_id IS NOT NULL THEN 'escalated'
             ELSE 'open' END AS status
      FROM commerce.delivery_support_requests request
      JOIN commerce.delivery_support_owners owner
        ON (owner.organization_id, owner.order_id) = (request.organization_id, request.order_id)
      LEFT JOIN commerce.delivery_support_escalations escalation
        ON (escalation.organization_id, escalation.request_id) = (request.organization_id, request.id)
        AND escalation.escalated_at <= ${context.now}
      LEFT JOIN commerce.delivery_support_resolutions resolution
        ON (resolution.organization_id, resolution.request_id) = (request.organization_id, request.id)
        AND resolution.resolved_at <= ${context.now}
      LEFT JOIN commerce.delivery_support_closures closure
        ON (closure.organization_id, closure.request_id) = (request.organization_id, request.id)
        AND closure.closed_at <= ${context.now}
      WHERE request.organization_id = ${context.organizationId} AND request.id = ${requestReference}
        AND owner.support_owner_principal_id = ${context.principal.id} AND request.submitted_at <= ${context.now}
    `);
    const row = result.rows[0];
    if (row) return { ...row, submittedAt: new Date(row.submittedAt) };
  }
}
