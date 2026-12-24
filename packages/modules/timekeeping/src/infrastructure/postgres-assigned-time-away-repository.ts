import { sql } from 'drizzle-orm';
import type { DatabaseTransaction } from '@wyatt/db';
import type { ExecutionContext } from '@wyatt/kernel';
import type {
  AssignedTimeAwayRepository,
  AssignTimeAwayRequestDecisionInput,
  AssignedTimeAwayRequest,
  ReassignTimeAwayRequestDecisionInput,
} from '../application/assigned-time-away.js';

export class PostgresAssignedTimeAwayRepository implements AssignedTimeAwayRepository {
  constructor(private readonly transaction: DatabaseTransaction) {}

  async assign(context: ExecutionContext, input: AssignTimeAwayRequestDecisionInput): Promise<boolean> {
    const result = await this.transaction.execute(sql`
      INSERT INTO timekeeping.time_away_approval_assignments
        (organization_id, request_id, assigned_approver_principal_id, assigned_by, assigned_at)
      SELECT request.organization_id, request.id, ${input.approverPrincipalId}, ${context.principal.id}, ${context.now}
      FROM timekeeping.time_away_requests request
      WHERE request.organization_id = ${context.organizationId}::uuid
        AND request.id = ${input.requestId}::uuid
        AND request.employee_principal_id <> ${input.approverPrincipalId}
        AND NOT EXISTS (
          SELECT 1 FROM timekeeping.time_away_decisions decision
          WHERE decision.organization_id = request.organization_id AND decision.request_id = request.id
        )
      ON CONFLICT DO NOTHING
      RETURNING request_id
    `);
    return result.rows.length > 0;
  }

  async reassign(context: ExecutionContext, input: ReassignTimeAwayRequestDecisionInput): Promise<boolean> {
    const locked = await this.transaction.execute(sql`
      SELECT assignment.request_id
      FROM timekeeping.time_away_approval_assignments assignment
      JOIN timekeeping.time_away_requests request
        ON request.organization_id = assignment.organization_id AND request.id = assignment.request_id
      WHERE assignment.organization_id = ${context.organizationId}::uuid
        AND assignment.request_id = ${input.requestId}::uuid
        AND assignment.assigned_approver_principal_id = ${input.currentApproverPrincipalId}
        AND request.employee_principal_id <> ${input.newApproverPrincipalId}
      FOR UPDATE OF assignment
    `);
    if (locked.rows.length === 0) return false;

    const decided = await this.transaction.execute(sql`
      SELECT 1 FROM timekeeping.time_away_decisions
      WHERE organization_id = ${context.organizationId}::uuid AND request_id = ${input.requestId}::uuid
      LIMIT 1
    `);
    if (decided.rows.length > 0) return false;

    const updated = await this.transaction.execute(sql`
      UPDATE timekeeping.time_away_approval_assignments
      SET assigned_approver_principal_id = ${input.newApproverPrincipalId},
        assigned_by = ${context.principal.id}, assigned_at = ${context.now}
      WHERE organization_id = ${context.organizationId}::uuid
        AND request_id = ${input.requestId}::uuid
        AND assigned_approver_principal_id = ${input.currentApproverPrincipalId}
      RETURNING request_id
    `);
    return updated.rows.length > 0;
  }

  async listPending(context: ExecutionContext): Promise<readonly AssignedTimeAwayRequest[]> {
    const result = await this.transaction.execute<{
      id: string; employeePrincipalId: string; requestReference: string; policyReference: string;
      startDate: string; endDate: string; submittedAt: string; employeeName: string | null;
    }>(sql`
      SELECT request.id, request.employee_principal_id AS "employeePrincipalId",
        request.request_reference AS "requestReference", request.policy_reference AS "policyReference",
        profile.display_name AS "employeeName",
        to_char(request.start_date, 'YYYY-MM-DD') AS "startDate", to_char(request.end_date, 'YYYY-MM-DD') AS "endDate",
        request.submitted_at AS "submittedAt"
      FROM timekeeping.time_away_approval_assignments assignment
      JOIN timekeeping.time_away_requests request
        ON request.organization_id = assignment.organization_id AND request.id = assignment.request_id
      LEFT JOIN workforce.employee_profile_account_links profile_link
        ON profile_link.organization_id = request.organization_id
        AND profile_link.employee_principal_id = request.employee_principal_id
      LEFT JOIN workforce.employee_profiles profile
        ON profile.organization_id = profile_link.organization_id AND profile.id = profile_link.employee_profile_id
      WHERE assignment.organization_id = ${context.organizationId}::uuid
        AND assignment.assigned_approver_principal_id = ${context.principal.id}
        AND request.employee_principal_id <> ${context.principal.id}
        AND request.submitted_at <= ${context.now}
        AND NOT EXISTS (
          SELECT 1 FROM timekeeping.time_away_decisions decision
          WHERE decision.organization_id = request.organization_id AND decision.request_id = request.id
        )
      ORDER BY request.submitted_at, request.id
    `);
    return result.rows.map(row => ({
      id: row.id, employeePrincipalId: row.employeePrincipalId as AssignedTimeAwayRequest['employeePrincipalId'],
      ...(row.employeeName ? { employeeName: row.employeeName } : {}),
      requestReference: row.requestReference, policyReference: row.policyReference,
      startDate: row.startDate, endDate: row.endDate, status: 'pending', submittedAt: new Date(row.submittedAt),
    }));
  }

  async decide(context: ExecutionContext, input: { requestId: string; decision: 'approved' | 'declined'; reason?: string }): Promise<boolean> {
    const locked = await this.transaction.execute(sql`
      SELECT assignment.request_id
      FROM timekeeping.time_away_approval_assignments assignment
      JOIN timekeeping.time_away_requests request
        ON request.organization_id = assignment.organization_id AND request.id = assignment.request_id
      WHERE assignment.organization_id = ${context.organizationId}::uuid
        AND assignment.request_id = ${input.requestId}::uuid
        AND assignment.assigned_approver_principal_id = ${context.principal.id}
        AND request.employee_principal_id <> ${context.principal.id}
        AND request.submitted_at <= ${context.now}
      FOR UPDATE OF assignment
    `);
    if (locked.rows.length === 0) return false;

    const result = await this.transaction.execute(sql`
      INSERT INTO timekeeping.time_away_decisions (organization_id, request_id, decision, reason, decided_by, decided_at)
      SELECT request.organization_id, request.id, ${input.decision}, ${input.reason ?? null}, ${context.principal.id}, ${context.now}
      FROM timekeeping.time_away_requests request
      JOIN timekeeping.time_away_approval_assignments assignment
        ON assignment.organization_id = request.organization_id AND assignment.request_id = request.id
      WHERE request.organization_id = ${context.organizationId}::uuid
        AND request.id = ${input.requestId}::uuid
        AND assignment.assigned_approver_principal_id = ${context.principal.id}
        AND request.employee_principal_id <> ${context.principal.id}
        AND request.submitted_at <= ${context.now}
      ON CONFLICT DO NOTHING
      RETURNING request_id
    `);
    return result.rows.length > 0;
  }
}
