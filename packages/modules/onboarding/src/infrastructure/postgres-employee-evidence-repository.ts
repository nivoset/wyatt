import { sql } from 'drizzle-orm';
import type { DatabaseTransaction } from '@wyatt/db';
import type { ExecutionContext } from '@wyatt/kernel';
import type {
  AssignedEmployeeEvidence, EmployeeEvidenceRepository, EmployeeEvidenceReview, RequestEmployeeEvidenceInput, ReviewEmployeeEvidenceInput, SubmitEmployeeEvidenceInput,
} from '../application/employee-evidence.ts';

function evidenceStatusAt(now: Date) {
  return sql`CASE WHEN reviewed_at <= ${now} THEN outcome
    WHEN submitted_at <= ${now} THEN 'submitted' ELSE 'requested' END`;
}

type EmployeeEvidenceReviewRow = Omit<EmployeeEvidenceReview, 'caseReference' | 'employeeName'> & {
  readonly caseReference: string | null;
  readonly employeeName: string | null;
};
type AssignedEmployeeEvidenceRow = Omit<AssignedEmployeeEvidence, 'caseReference' | 'employeeName'> & {
  readonly caseReference: string | null;
  readonly employeeName: string | null;
};

export class PostgresEmployeeEvidenceRepository implements EmployeeEvidenceRepository {
  constructor(private readonly transaction: DatabaseTransaction) {}

  async request(context: ExecutionContext, input: RequestEmployeeEvidenceInput) {
    const result = await this.transaction.execute<{ id: string }>(sql`
      INSERT INTO onboarding.employee_evidence (organization_id, employee_principal_id, requirement, case_reference, requested_at, reviewer_principal_id)
      SELECT organization_id, employee_principal_id, ${input.requirement}, ${input.caseReference ?? null}, ${context.now}, ${context.principal.id}
      FROM onboarding.employee_onboarding_plans
      WHERE organization_id = ${context.organizationId}::uuid AND employee_principal_id = ${input.employeePrincipalId}
        AND prepared_at <= ${context.now}
      RETURNING id
    `);
    return result.rows[0]?.id;
  }

  async submit(context: ExecutionContext, input: SubmitEmployeeEvidenceInput) {
    const result = await this.transaction.execute(sql`
      UPDATE onboarding.employee_evidence SET document_reference = ${input.documentReference}::uuid,
        submitted_at = coalesce(submitted_at, ${context.now})
      WHERE organization_id = ${context.organizationId}::uuid AND id = ${input.requestId}::uuid
        AND employee_principal_id = ${context.principal.id} AND requested_at <= ${context.now}
        AND (submitted_at IS NULL OR (submitted_at <= ${context.now} AND document_reference = ${input.documentReference}::uuid))
      RETURNING id
    `);
    return result.rows.length > 0;
  }

  async read(context: ExecutionContext, id: string) {
    const result = await this.transaction.execute<EmployeeEvidenceReviewRow>(sql`
      SELECT evidence.requirement, evidence.case_reference AS "caseReference", profile.display_name AS "employeeName",
        CASE WHEN evidence.submitted_at <= ${context.now} THEN evidence.document_reference END AS "documentReference",
        ${evidenceStatusAt(context.now)} AS status,
        CASE WHEN evidence.reviewed_at <= ${context.now} THEN evidence.reason END AS reason
      FROM onboarding.employee_evidence evidence
      LEFT JOIN workforce.employee_profile_account_links profile_link
        ON profile_link.organization_id = evidence.organization_id
        AND profile_link.employee_principal_id = evidence.employee_principal_id
      LEFT JOIN workforce.employee_profiles profile
        ON profile.organization_id = profile_link.organization_id AND profile.id = profile_link.employee_profile_id
      WHERE evidence.organization_id = ${context.organizationId}::uuid AND evidence.id = ${id}::uuid
        AND evidence.reviewer_principal_id = ${context.principal.id} AND evidence.requested_at <= ${context.now}
    `);
    const row = result.rows[0];
    if (!row) return undefined;
    const { employeeName, caseReference, ...review } = row;
    return {
      ...review,
      ...(employeeName ? { employeeName } : {}),
      ...(caseReference ? { caseReference } : {}),
    };
  }

  async listAssigned(context: ExecutionContext) {
    const result = await this.transaction.execute<AssignedEmployeeEvidenceRow>(sql`
      SELECT evidence.id AS "requestId", evidence.employee_principal_id AS "employeePrincipalId",
        evidence.requirement, evidence.case_reference AS "caseReference", profile.display_name AS "employeeName", ${evidenceStatusAt(context.now)} AS status
      FROM onboarding.employee_evidence evidence
      LEFT JOIN workforce.employee_profile_account_links profile_link
        ON profile_link.organization_id = evidence.organization_id
        AND profile_link.employee_principal_id = evidence.employee_principal_id
      LEFT JOIN workforce.employee_profiles profile
        ON profile.organization_id = profile_link.organization_id AND profile.id = profile_link.employee_profile_id
      WHERE evidence.organization_id = ${context.organizationId}::uuid
        AND evidence.reviewer_principal_id = ${context.principal.id} AND evidence.requested_at <= ${context.now}
      ORDER BY evidence.requested_at DESC, evidence.id
    `);
    return result.rows.map(({ employeeName, caseReference, ...item }) => ({
      ...item,
      ...(employeeName ? { employeeName } : {}),
      ...(caseReference ? { caseReference } : {}),
    }));
  }

  async review(context: ExecutionContext, input: ReviewEmployeeEvidenceInput) {
    const result = await this.transaction.execute(sql`
      UPDATE onboarding.employee_evidence SET outcome = ${input.outcome},
        reason = ${input.outcome === 'needs_correction' ? input.reason : null}, reviewed_at = ${context.now}
      WHERE organization_id = ${context.organizationId}::uuid AND id = ${input.requestId}::uuid
        AND reviewer_principal_id = ${context.principal.id} AND submitted_at <= ${context.now} AND reviewed_at IS NULL
      RETURNING id
    `);
    return result.rows.length > 0;
  }
}
