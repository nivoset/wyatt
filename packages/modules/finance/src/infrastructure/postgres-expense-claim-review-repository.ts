import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import type { DatabaseTransaction } from '@wyatt/db';
import type { OrganizationId, PrincipalId } from '@wyatt/kernel';
import type {
  CorrectReturnedExpenseClaimInput,
  ExpenseClaimHistoryEntry,
  ExpenseClaim,
  ExpenseClaimDetails,
  OwnExpenseClaimDetails,
  SubmitExpenseClaimInput,
} from '../contracts.js';
import type {
  ExpenseClaimCorrector,
  ExpenseClaimReader,
  ExpenseClaimRepository,
  ExpenseClaimReturner,
  ExpenseClaimReviewReader,
  ExpenseClaimWorkflowDecider,
} from '../application/ports.js';

export class PostgresExpenseClaimReviewRepository {
  constructor(protected readonly transaction: DatabaseTransaction) {}

  async findClaimForReview(
    organizationId: OrganizationId,
    claimId: string,
  ): Promise<ExpenseClaimDetails | undefined> {
    return this.findClaimDetails(organizationId, claimId);
  }

  protected async findClaimDetails(
    organizationId: OrganizationId,
    claimId: string,
    employeePrincipalId?: PrincipalId,
  ): Promise<ExpenseClaimDetails | undefined> {
    const employeeFilter = employeePrincipalId === undefined
      ? sql``
      : sql`AND c.employee_principal_id = ${employeePrincipalId}`;
    const result = await this.transaction.execute(sql`
      SELECT c.id, c.employee_principal_id, c.amount, to_char(c.transaction_date, 'YYYY-MM-DD') AS transaction_date,
        c.currency, h.purpose, h.receipt_reference, h.missing_receipt_explanation,
        h.possible_duplicate, h.review_status
      FROM finance.expense_claims c
      JOIN LATERAL (
        SELECT purpose, receipt_reference, missing_receipt_explanation, possible_duplicate, review_status
        FROM finance.expense_claim_history
        WHERE organization_id = c.organization_id AND claim_id = c.id
        ORDER BY event_sequence DESC
        LIMIT 1
      ) h ON true
      WHERE c.organization_id = ${organizationId}::uuid
        AND c.id = ${claimId}::uuid
        ${employeeFilter}
    `);
    const row = result.rows[0];
    if (!row) return undefined;
    const historyResult = await this.transaction.execute(sql`
      SELECT event_type, amount, to_char(transaction_date, 'YYYY-MM-DD') AS transaction_date,
        currency, purpose, receipt_reference, missing_receipt_explanation, possible_duplicate,
        review_status, return_reason, decision_reasons, recorded_at
      FROM finance.expense_claim_history
      WHERE organization_id = ${organizationId}::uuid
        AND claim_id = ${claimId}::uuid
        AND employee_principal_id = ${row.employee_principal_id}
      ORDER BY event_sequence
    `);
    const decisionHistory = historyResult.rows.map((entry) => {
      const reasons = readDecisionReasons(entry.decision_reasons);
      return {
        eventType: String(entry.event_type) as ExpenseClaimHistoryEntry['eventType'],
        amount: Number(entry.amount),
        transactionDate: String(entry.transaction_date),
        currency: String(entry.currency),
        purpose: String(entry.purpose),
        ...(entry.receipt_reference == null ? {} : { receiptReference: String(entry.receipt_reference) }),
        ...(entry.missing_receipt_explanation == null
          ? {}
          : { missingReceiptExplanation: String(entry.missing_receipt_explanation) }),
        possibleDuplicate: entry.possible_duplicate === true,
        reviewStatus: String(entry.review_status) as ExpenseClaimHistoryEntry['reviewStatus'],
        ...(entry.return_reason == null ? {} : { reason: String(entry.return_reason) }),
        ...(reasons.length === 0 ? {} : { reasons }),
        recordedAt: entry.recorded_at instanceof Date ? entry.recorded_at : new Date(String(entry.recorded_at)),
      };
    });
    return {
      id: String(row.id),
      amount: Number(row.amount),
      currency: String(row.currency),
      transactionDate: String(row.transaction_date),
      conversionBasis: null,
      purpose: String(row.purpose),
      ...(row.receipt_reference == null ? {} : { receiptReference: String(row.receipt_reference) }),
      ...(row.missing_receipt_explanation == null
        ? {}
        : { missingReceiptExplanation: String(row.missing_receipt_explanation) }),
      employeePrincipalId: String(row.employee_principal_id) as PrincipalId,
      possibleDuplicate: row.possible_duplicate === true,
      reviewStatus: String(row.review_status) as ExpenseClaimDetails['reviewStatus'],
      decisionHistory,
    };
  }


  async decidePendingClaim(
    organizationId: OrganizationId,
    actorId: PrincipalId,
    claimId: string,
    outcome: 'approved' | 'rejected',
    reasons: readonly string[],
    decidedAt: Date,
  ): Promise<ExpenseClaim | undefined> {
    await this.transaction.execute(sql`
      SELECT pg_advisory_xact_lock(hashtextextended(
        jsonb_build_array(${organizationId}::text, ${claimId}::text)::text,
        0
      ))
    `);
    const result = await this.transaction.execute(sql`
      SELECT c.id, c.organization_id, c.employee_principal_id, c.amount,
        to_char(c.transaction_date, 'YYYY-MM-DD') AS transaction_date, c.currency, c.submitted_at,
        h.event_sequence, h.purpose, h.receipt_reference, h.missing_receipt_explanation,
        h.possible_duplicate, h.review_status
      FROM finance.expense_claims c
      JOIN LATERAL (
        SELECT event_sequence, purpose, receipt_reference, missing_receipt_explanation,
          possible_duplicate, review_status
        FROM finance.expense_claim_history
        WHERE organization_id = c.organization_id AND claim_id = c.id
        ORDER BY event_sequence DESC
        LIMIT 1
      ) h ON true
      WHERE c.organization_id = ${organizationId}::uuid
        AND c.id = ${claimId}::uuid
    `);
    const row = result.rows[0];
    if (!row || row.review_status !== 'pending_review') return undefined;

    await this.transaction.execute(sql`
      INSERT INTO finance.expense_claim_history (
        organization_id, id, claim_id, event_sequence, employee_principal_id, actor_principal_id,
        event_type, review_status, amount, transaction_date, currency, purpose, receipt_reference,
        missing_receipt_explanation, possible_duplicate, return_reason, decision_reasons, recorded_at
      ) VALUES (
        ${organizationId}::uuid, ${randomUUID()}::uuid, ${claimId}::uuid, ${Number(row.event_sequence) + 1},
        ${String(row.employee_principal_id)}, ${actorId}, ${outcome}, ${outcome},
        ${Number(row.amount)}, ${String(row.transaction_date)}::date, ${String(row.currency)},
        ${String(row.purpose)}, ${row.receipt_reference ?? null}, ${row.missing_receipt_explanation ?? null},
        ${row.possible_duplicate === true}, NULL, ${JSON.stringify(reasons)}::jsonb, ${decidedAt}
      )
    `);
    return {
      id: String(row.id),
      organizationId: String(row.organization_id) as OrganizationId,
      employeePrincipalId: String(row.employee_principal_id) as PrincipalId,
      amount: Number(row.amount),
      transactionDate: String(row.transaction_date),
      currency: String(row.currency),
      purpose: String(row.purpose),
      ...(row.receipt_reference == null ? {} : { receiptReference: String(row.receipt_reference) }),
      ...(row.missing_receipt_explanation == null
        ? {}
        : { missingReceiptExplanation: String(row.missing_receipt_explanation) }),
      possibleDuplicate: row.possible_duplicate === true,
      reviewStatus: outcome,
      submittedAt: row.submitted_at instanceof Date ? row.submitted_at : new Date(String(row.submitted_at)),
    };
  }

}

function readDecisionReasons(value: unknown): readonly string[] {
  if (!Array.isArray(value) || !value.every((reason) => typeof reason === 'string' && reason.trim().length > 0)) {
    throw new TypeError('Expense claim history contains invalid decision reasons');
  }
  return value;
}
