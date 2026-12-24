import { sql } from 'drizzle-orm';
import type { DatabaseTransaction } from '@wyatt/db';
import type { ExecutionContext, PrincipalId } from '@wyatt/kernel';
import type { ContractorReminderCandidate, ContractorReminderPreviewRepository } from '../application/contractor-reminder-preview.ts';

type CandidateRow = {
  contractorPrincipalId: string;
  onboardingId: string;
  contractorName: string;
  destinationEmail: string;
  taskNames: string[];
};

export class PostgresContractorReminderPreviewRepository implements ContractorReminderPreviewRepository {
  constructor(private readonly transaction: DatabaseTransaction) {}

  async listCandidates(context: ExecutionContext): Promise<readonly ContractorReminderCandidate[]> {
    const result = await this.transaction.execute<CandidateRow>(sql`
      SELECT onboarding.contractor_principal_id AS "contractorPrincipalId",
        onboarding.id AS "onboardingId",
        invitation.contractor_name AS "contractorName",
        invitation.destination_email AS "destinationEmail",
        array_agg(review.task_name ORDER BY review.task_name, review.id) AS "taskNames"
      FROM onboarding.contractor_onboardings onboarding
      JOIN access.contractor_memberships membership
        ON membership.organization_id = onboarding.organization_id
        AND membership.principal_id = onboarding.contractor_principal_id
      JOIN onboarding.contractor_invitations invitation
        ON invitation.organization_id = membership.organization_id
        AND invitation.id = membership.invitation_id
        AND invitation.status = 'redeemed'
        AND invitation.redeemed_by_principal_id = membership.principal_id
      JOIN onboarding.contractor_document_reviews review
        ON review.organization_id = onboarding.organization_id
        AND review.contractor_onboarding_id = onboarding.id
      WHERE onboarding.organization_id = ${context.organizationId}::uuid
        AND onboarding.status = 'pending'
      GROUP BY onboarding.contractor_principal_id, onboarding.id, invitation.contractor_name, invitation.destination_email
      ORDER BY invitation.contractor_name, onboarding.contractor_principal_id
    `);
    return result.rows.map(fromRow);
  }

  async findCandidate(context: ExecutionContext, target: PrincipalId): Promise<ContractorReminderCandidate | undefined> {
    const result = await this.transaction.execute<CandidateRow>(sql`
      SELECT onboarding.contractor_principal_id AS "contractorPrincipalId",
        onboarding.id AS "onboardingId",
        invitation.contractor_name AS "contractorName",
        invitation.destination_email AS "destinationEmail",
        array_agg(review.task_name ORDER BY review.task_name, review.id) AS "taskNames"
      FROM onboarding.contractor_onboardings onboarding
      JOIN access.contractor_memberships membership
        ON membership.organization_id = onboarding.organization_id
        AND membership.principal_id = onboarding.contractor_principal_id
      JOIN onboarding.contractor_invitations invitation
        ON invitation.organization_id = membership.organization_id
        AND invitation.id = membership.invitation_id
        AND invitation.status = 'redeemed'
        AND invitation.redeemed_by_principal_id = membership.principal_id
      JOIN onboarding.contractor_document_reviews review
        ON review.organization_id = onboarding.organization_id
        AND review.contractor_onboarding_id = onboarding.id
      WHERE onboarding.organization_id = ${context.organizationId}::uuid
        AND onboarding.contractor_principal_id = ${target}
        AND onboarding.status = 'pending'
      GROUP BY onboarding.contractor_principal_id, onboarding.id, invitation.contractor_name, invitation.destination_email
    `);
    const row = result.rows[0];
    return row ? fromRow(row) : undefined;
  }

  async claimConfirmation(context: ExecutionContext, confirmationId: string, target: PrincipalId) {
    const inserted = await this.transaction.execute<{ id: string }>(sql`
      INSERT INTO onboarding.contractor_reminder_confirmations
        (organization_id, id, contractor_principal_id, confirmed_at)
      VALUES (${context.organizationId}::uuid, ${confirmationId}::uuid, ${target}, ${context.now})
      ON CONFLICT (organization_id, id) DO NOTHING
      RETURNING id
    `);
    if (inserted.rows[0]) return 'created' as const;
    const existing = await this.transaction.execute<{ contractorPrincipalId: string }>(sql`
      SELECT contractor_principal_id AS "contractorPrincipalId"
      FROM onboarding.contractor_reminder_confirmations
      WHERE organization_id = ${context.organizationId}::uuid AND id = ${confirmationId}::uuid
    `);
    return existing.rows[0]?.contractorPrincipalId === target ? 'duplicate' as const : undefined;
  }
}

function fromRow(row: CandidateRow): ContractorReminderCandidate {
  return {
    contractorPrincipalId: row.contractorPrincipalId as PrincipalId,
    onboardingId: row.onboardingId,
    contractorName: row.contractorName,
    destinationEmail: row.destinationEmail,
    outstandingTaskNames: row.taskNames,
  };
}
