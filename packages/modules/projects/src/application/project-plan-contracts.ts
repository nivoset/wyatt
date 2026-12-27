import type { ExecutionContext } from '@wyatt/kernel';

export const PROJECT_BUDGET_EXCEPTION_ACTION = 'projects.budget_exception.approve';
export const PROJECT_RISK_DISPOSITION_ACTION = 'projects.risk.disposition';
export const PROJECT_SCOPE_CHANGE_REVIEW_ACTION = 'projects.scope_change.review';
export const PROJECT_PLAN_APPROVAL_ACTION = 'projects.plan.approve';
export const APPLY_PROJECT_PLAN_WORKFLOW_DECISION = 'projects.plan.workflow.apply';

export type PlanProposal = {
  outcome: string;
  deliverables: string[];
  ownerPrincipalId: string;
  milestones: { name: string; targetDate: string }[];
  resourceNeeds: string[];
  costEstimate: { amountMinor: number; currency: string };
  assumptions: string[];
};

export type SubmitProjectPlanInput = PlanProposal & { planId: string };
export type ProjectPlanDecisionInput = { planId: string; outcome: 'approved' | 'rejected'; reasons: readonly string[] };
export type ProjectPlan = SubmitProjectPlanInput & {
  submittedAt: Date;
  status: 'pending_approval' | ProjectPlanDecisionInput['outcome'];
  decision: { reasons: readonly string[]; recordedAt: Date } | null;
};

type ScopeChangeImpacts = {
  schedule: string;
  capacity: string;
  cost: string;
  risk: string;
  acceptance: string;
};

export type ProposeScopeChangeInput = {
  changeId: string;
  planId: string;
  deliverable: string;
  impacts: ScopeChangeImpacts;
};

export type ProjectScopeChange = ProposeScopeChangeInput & { submittedAt: Date };

export type RecordProjectRiskInput = {
  planId: string;
  riskId: string;
  risk: string;
  impact: string;
  ownerPrincipalId: string;
  requestedDecision: string;
  exposure: number;
  tolerance: number;
  leadAuthority: number;
};

export type ProjectRiskRecord = RecordProjectRiskInput & { recordedAt: Date; escalatedAt: Date | null };

export type ProjectRiskReview = ProjectRiskRecord & (
  | { status: 'open'; disposition: null }
  | { status: 'disposed'; disposition: { outcome: 'approved' | 'rejected'; reasons: readonly string[] } }
);

export type RequestBudgetExceptionInput = {
  planId: string;
  exceptionId: string;
  forecastAmountMinor: number;
  proposedAmountMinor: number;
  effectiveDate: string;
};

export type BudgetTerms = { baselineAmountMinor: number; currency: string };

export type BudgetExceptionRecord = RequestBudgetExceptionInput & BudgetTerms & { requestedAt: Date };

export type BudgetExceptionReview = BudgetExceptionRecord & {
  decision: 'pending' | 'approved' | 'rejected';
  rationale: readonly string[];
  approvedAmountMinor: number | null;
  effectiveFundingAmountMinor: number | null;
};

export type ProjectMilestoneInput = { planId: string; milestoneIndex: number };

export type RecordMilestoneProgressInput = ProjectMilestoneInput & {
  ownerPrincipalId: string;
  forecastDate: string;
  completed: boolean;
};

export type MilestoneProgress = Omit<RecordMilestoneProgressInput, keyof ProjectMilestoneInput> & { recordedAt: Date };

export type ProjectMilestoneReview = ProjectMilestoneInput & {
  name: string;
  targetDate: string;
  ownerPrincipalId: string;
  forecastDate: string | null;
  status: 'incomplete' | 'late' | 'completed';
  progressRecordedAt: Date | null;
};

export type AcceptProjectDeliverableInput = { planId: string; deliverableIndex: number; evidence: string };

export type ProjectDeliverableAcceptanceReference = { planId: string; deliverableIndex: number };
export type RecordIncompleteProjectDeliverableAcceptanceInput = ProjectDeliverableAcceptanceReference & {
  unmetCriterion: string;
};
export type ProjectDeliverableAcceptanceReview = RecordIncompleteProjectDeliverableAcceptanceInput & {
  decision: 'incomplete';
  actorPrincipalId: string;
  decidedAt: Date;
};

export type CloseoutDisposition = { item: string; ownerPrincipalId: string; disposition: string };

export type CloseProjectInput = {
  planId: string;
  outcome: string;
  finalCostAmountMinor: number;
  unresolvedRisks: CloseoutDisposition[];
  handoffs: CloseoutDisposition[];
};

export type CloseoutRecord = CloseProjectInput & { currency: string; closedAt: Date };

export type ProjectCloseoutReview =
  | { status: 'open'; missingDeliverableIndexes: number[]; record: null }
  | { status: 'complete'; missingDeliverableIndexes: []; record: CloseoutRecord };

export interface ProjectPlansRepository {
  acceptDeliverable(context: ExecutionContext, input: AcceptProjectDeliverableInput): Promise<boolean>;
  listAcceptedDeliverables(context: ExecutionContext, planId: string): Promise<readonly number[]>;
  recordIncompleteAcceptance(context: ExecutionContext, input: RecordIncompleteProjectDeliverableAcceptanceInput): Promise<boolean>;
  readAcceptanceReview(context: ExecutionContext, input: ProjectDeliverableAcceptanceReference): Promise<ProjectDeliverableAcceptanceReview | undefined>;
  closeProject(context: ExecutionContext, input: CloseProjectInput & { currency: string }): Promise<boolean>;
  readCloseout(context: ExecutionContext, planId: string): Promise<CloseoutRecord | undefined>;
  recordMilestoneProgress(context: ExecutionContext, input: RecordMilestoneProgressInput): Promise<boolean>;
  readMilestoneProgress(context: ExecutionContext, input: ProjectMilestoneInput): Promise<MilestoneProgress | undefined>;
  requestBudgetException(context: ExecutionContext, input: RequestBudgetExceptionInput & BudgetTerms): Promise<'created' | 'retry' | 'conflict'>;
  readBudgetException(context: ExecutionContext, exceptionId: string): Promise<BudgetExceptionRecord | undefined>;
  recordRisk(context: ExecutionContext, input: RecordProjectRiskInput): Promise<boolean>;
  readRisk(context: ExecutionContext, riskId: string): Promise<ProjectRiskRecord | undefined>;
  markRiskEscalated(context: ExecutionContext, riskId: string): Promise<boolean>;
  submit(context: ExecutionContext, input: SubmitProjectPlanInput): Promise<'created' | 'retry' | 'conflict'>;
  proposeChange(context: ExecutionContext, input: ProposeScopeChangeInput): Promise<'created' | 'retry' | 'conflict'>;
  readChange(context: ExecutionContext, changeId: string): Promise<ProjectScopeChange | undefined>;
  read(context: ExecutionContext, planId: string): Promise<ProjectPlan | undefined>;
  applyDecision(context: ExecutionContext, input: ProjectPlanDecisionInput): Promise<boolean>;
}

type ApprovalInput = { action: string; subjectId: string };
export type ProjectPlanApproval = {
  approvalGate?: (input: ApprovalInput & { readonly asOf?: Date }) => Promise<unknown>;
  workflowApprovalRequest?: (input: ApprovalInput) => Promise<void>;
};

