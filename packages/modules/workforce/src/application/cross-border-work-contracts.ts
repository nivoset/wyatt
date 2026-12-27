import type { ExecutionContext } from '@wyatt/kernel';

export const localReviewQuestions = {
  payroll: 'What local payroll and reporting obligations apply?',
  tax: 'What local tax obligations apply to the worker and entity?',
  social_security: 'What social-security coverage and contributions apply?',
  immigration: 'What work authorization or immigration requirements apply?',
  employment: 'What employment and worker-classification requirements apply?',
} as const;

export type LocalWorkReviewTopic = keyof typeof localReviewQuestions;
export type DesignateLocalWorkReviewOwnerInput = { country: string; topic: LocalWorkReviewTopic; reviewerPrincipalId: string };
export type CrossBorderWorkProposalInput = {
  workerReference: string;
  engagementModel: 'employee' | 'contractor' | null;
  entityReference: string | null;
  originCountry: string;
  destinationCountry: string;
  workLocation: string;
  workPattern?: string;
  startsOn: string;
  endsOn: string;
};
export type LocalWorkReviewTask = DesignateLocalWorkReviewOwnerInput & { question: string; response?: string };
export type CrossBorderWorkReview = {
  facts: CrossBorderWorkProposalInput;
  status: 'pending_local_review' | 'blocked_pending_classification' | 'approved' | 'needs_reassessment';
  approvalReference?: string;
  supersedesId?: string;
  reassessmentId?: string;
  blockers?: readonly ('legal_entity_unconfirmed' | 'engagement_model_unconfirmed')[];
  tasks: readonly LocalWorkReviewTask[];
};

export type LocalWorkReviewQuestion = Pick<LocalWorkReviewTask, 'country' | 'topic' | 'question'>;

export type RecordCrossBorderWorkApprovalInput = { proposalId: string; approvalReference: string };
export type ReassessCrossBorderWorkInput = { proposalId: string; destinationCountry: string; workLocation: string; workPattern?: string };

type RecordedCrossBorderReview = Pick<CrossBorderWorkReview, 'facts' | 'tasks' | 'approvalReference' | 'supersedesId' | 'reassessmentId'>;

type LocalReviewHandoffKey = { proposalId: string; country: string; topic: LocalWorkReviewTopic };

export type UpdateLocalWorkReviewHandoffInput = LocalReviewHandoffKey & (
  | { action: 'schedule'; responseDueAt: Date }
  | { action: 'respond'; response: string }
  | { action: 'reassign'; reviewerPrincipalId: string; responseDueAt: Date }
);
export type OverdueLocalWorkReview = LocalReviewHandoffKey & { reviewerPrincipalId: string; responseDueAt: Date };

export type RecordWorkerMobilityArrangementInput = {
  workerPrincipalId: string;
  engagementModel: 'employee' | 'contractor';
  entityReference: string;
  originCountry: string;
  intakeOwnerPrincipalId: string;
};
export type SubmitWorkerMobilityRequestInput = {
  destinationCountry: string;
  workLocation: string;
  startsOn: string;
  endsOn: string;
  workPattern: string;
};
export type CorrectWorkerMobilityRequestInput = Omit<SubmitWorkerMobilityRequestInput, 'workPattern'> & { proposalId: string };
export type WorkerMobilityRequest = {
  reportedPlans: SubmitWorkerMobilityRequestInput;
  status: CrossBorderWorkReview['status'];
  replacementProposalId?: string;
  guidance: string;
};
type RecordedWorkerMobilityArrangement = Omit<RecordWorkerMobilityArrangementInput, 'workerPrincipalId'> & { workerReference: string };

export type WorkerMobilityFollowup = {
  readonly proposalId: string;
  readonly intakeOwnerPrincipalId: string;
  readonly requestedAt: Date;
};

export interface CrossBorderWorkReviewRepository {
  designate(context: ExecutionContext, input: DesignateLocalWorkReviewOwnerInput): Promise<boolean>;
  record(context: ExecutionContext, input: CrossBorderWorkProposalInput, questions: readonly LocalWorkReviewQuestion[], supersedesId?: string, workerRequest?: { intakeOwnerPrincipalId: string }): Promise<string | undefined>;
  recordWorkerArrangement(context: ExecutionContext, input: RecordWorkerMobilityArrangementInput): Promise<boolean>;
  findOwnWorkerArrangement(context: ExecutionContext): Promise<RecordedWorkerMobilityArrangement | undefined>;
  findOwnMobilityRequest(context: ExecutionContext, proposalId: string): Promise<Pick<RecordedCrossBorderReview, 'facts' | 'approvalReference' | 'reassessmentId'> | undefined>;
  requestWorkerFollowup(context: ExecutionContext, proposalId: string): Promise<WorkerMobilityFollowup | undefined>;
  listWorkerFollowups(context: ExecutionContext): Promise<readonly WorkerMobilityFollowup[]>;
  updateHandoff(context: ExecutionContext, input: UpdateLocalWorkReviewHandoffInput): Promise<boolean>;
  listOverdueHandoffs(context: ExecutionContext): Promise<readonly OverdueLocalWorkReview[]>;
  recordApproval(context: ExecutionContext, input: RecordCrossBorderWorkApprovalInput): Promise<boolean>;
  find(context: ExecutionContext, proposalId: string, intakeAccess: boolean): Promise<RecordedCrossBorderReview | undefined>;
}

