import { sql } from 'drizzle-orm';
import type { DatabaseTransaction } from '@wyatt/db';
import type { ExecutionContext } from '@wyatt/kernel';
import type {
  AcceptProjectDeliverableInput,
  ProjectDeliverableAcceptanceReference,
  ProjectDeliverableAcceptanceReview,
  RecordIncompleteProjectDeliverableAcceptanceInput,
} from '../application/project-plans.ts';

export class PostgresProjectDeliverableAcceptanceRepository {
  constructor(protected readonly transaction: DatabaseTransaction) {}

  private async lockDeliverableAcceptance(context: ExecutionContext, planId: string, deliverableIndex: number) {
    const lockKey = `${context.organizationId}:${planId}:${deliverableIndex}`;
    await this.transaction.execute(sql`
      SELECT pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))
    `);
  }


  async acceptDeliverable(context: ExecutionContext, { planId, deliverableIndex, evidence }: AcceptProjectDeliverableInput): Promise<boolean> {
    await this.lockDeliverableAcceptance(context, planId, deliverableIndex);
    const inserted = await this.transaction.execute(sql`
      INSERT INTO projects.deliverable_acceptances (organization_id, plan_id, deliverable_index, accepted_by, accepted_at, evidence)
      VALUES (${context.organizationId}, ${planId}, ${deliverableIndex}, ${context.principal.id}, ${context.now}, ${evidence})
      ON CONFLICT (organization_id, plan_id, deliverable_index) DO NOTHING RETURNING plan_id
    `);
    if (inserted.rows.length) return true;
    const retry = await this.transaction.execute(sql`
      SELECT 1 FROM projects.deliverable_acceptances
      WHERE organization_id = ${context.organizationId} AND plan_id = ${planId} AND deliverable_index = ${deliverableIndex}
        AND accepted_by = ${context.principal.id} AND evidence = ${evidence} AND accepted_at <= ${context.now}
    `);
    return retry.rows.length > 0;
  }

  async recordIncompleteAcceptance(
    context: ExecutionContext, { planId, deliverableIndex, unmetCriterion }: RecordIncompleteProjectDeliverableAcceptanceInput,
  ): Promise<boolean> {
    await this.lockDeliverableAcceptance(context, planId, deliverableIndex);
    const inserted = await this.transaction.execute(sql`
      INSERT INTO projects.deliverable_acceptance_reviews (
        organization_id, plan_id, deliverable_index, decision, unmet_criterion, actor_principal_id, decided_at
      )
      SELECT ${context.organizationId}, ${planId}, ${deliverableIndex}, 'incomplete', ${unmetCriterion},
        ${context.principal.id}, ${context.now}
      WHERE NOT EXISTS (
        SELECT 1 FROM projects.deliverable_acceptances
        WHERE organization_id = ${context.organizationId} AND plan_id = ${planId}
          AND deliverable_index = ${deliverableIndex}
      )
      ON CONFLICT (organization_id, plan_id, deliverable_index) DO NOTHING
      RETURNING plan_id
    `);
    if (inserted.rows.length) return true;
    const retry = await this.transaction.execute(sql`
      SELECT 1 FROM projects.deliverable_acceptance_reviews
      WHERE organization_id = ${context.organizationId} AND plan_id = ${planId}
        AND deliverable_index = ${deliverableIndex} AND decision = 'incomplete'
        AND unmet_criterion = ${unmetCriterion} AND actor_principal_id = ${context.principal.id}
        AND decided_at <= ${context.now}
    `);
    return retry.rows.length > 0;
  }

  async readAcceptanceReview(
    context: ExecutionContext, { planId, deliverableIndex }: ProjectDeliverableAcceptanceReference,
  ): Promise<ProjectDeliverableAcceptanceReview | undefined> {
    const result = await this.transaction.execute<{
      decision: 'incomplete';
      unmetCriterion: string;
      actorPrincipalId: string;
      decidedAt: Date | string;
    }>(sql`
      SELECT decision, unmet_criterion AS "unmetCriterion", actor_principal_id AS "actorPrincipalId",
        decided_at AS "decidedAt"
      FROM projects.deliverable_acceptance_reviews
      WHERE organization_id = ${context.organizationId} AND plan_id = ${planId}
        AND deliverable_index = ${deliverableIndex} AND decided_at <= ${context.now}
    `);
    const row = result.rows[0];
    return row ? {
      planId, deliverableIndex, ...row,
      decidedAt: row.decidedAt instanceof Date ? row.decidedAt : new Date(row.decidedAt),
    } : undefined;
  }

  async listAcceptedDeliverables(context: ExecutionContext, planId: string) {
    const result = await this.transaction.execute<{ deliverable_index: string | number }>(sql`
      SELECT deliverable_index FROM projects.deliverable_acceptances
      WHERE organization_id = ${context.organizationId} AND plan_id = ${planId} AND accepted_at <= ${context.now}
    `);
    return result.rows.map(({ deliverable_index }) => Number(deliverable_index));
  }

}
