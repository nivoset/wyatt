import type { ExecutionContext, OrganizationId, Principal, Result } from '@wyatt/kernel';
import type { CONTRACTOR_MEMBERSHIP_GRANT_PERMISSION, createAccessModule } from '@wyatt/access';
import type { ContractorMembership, RecordContractorMembershipFromInvitationInput } from '@wyatt/access/contracts';
import type { Database, DatabaseTransaction } from '@wyatt/db';
import type { createOrganizationModule } from '@wyatt/organization';
import type { ConfigureContractorInvitationExpiryInput, ContractorInvitationExpiry, CreateWorkspaceInput, Workspace } from '@wyatt/organization/contracts';
import type { createOnboardingModule } from '@wyatt/onboarding';
import type { ContractorOnboardingPreparation, ContractingBusinessIdentity, IssueContractorInvitationInput, ContractorInvitation, ContractorInvitationRedemption, RecordContractingBusinessIdentityInput, WorkspaceAdministratorReader, ContractorInvitationExpiryReader, WorkspaceProfileReader, EmployeeI9ReviewStatus, GetEmployeeI9ReviewInput, RecordEmployeeI9ReviewInput, RecordEmployeeI9ReviewOutput, ContractorOnboarding, StartContractorOnboardingInput } from '@wyatt/onboarding';
import type { createRecruitingModule, RECRUITING_RECORD_PURGE_PERMISSION, RECRUITING_RETENTION_PURGE_JOB_NAME } from '@wyatt/recruiting';
import type { AccommodationAssignment, AccommodationAssignmentInput, AccommodationRequest, AccommodationRequestInput, ApprovedRequisitionInput, AssessmentDecision, AssessmentDecisionInput, CandidateApplication, CandidateOffer, CreateOfferTermsInput, GetOfferResponseStatusInput, OfferResponseStatus, OfferTerms, PublicationInput, PublishedVacancy, RecordSelectionDecisionInput, Requisition, RespondToOfferInput, ReviewCandidateOfferInput, SelectionDecision, SendOfferInput, ShortlistDecision, ShortlistDecisionInput, SubmitCandidateApplicationInput, RecruitingLegalHold, RecruitingRecordPurgeResult, RecruitingRecordType } from '@wyatt/recruiting';
import type { createApprovalRequestForSubject, createWorkflowModule, getApprovalGate } from '@wyatt/workflow';
import type { ApprovalGateInput, ApprovalGateResult, ApprovalRequestSummary, ApprovalGroup, ApprovalPolicy, ConfigureApprovalGroupInput, ConfigureApprovalPolicyInput, DecideApprovalRequestInput, PolicyApprovalAssignment, RequestApprovalInput } from '@wyatt/workflow';
import type { createProcurementModule } from '@wyatt/procurement';
import type {
  BusinessNeedRequest,
  ProposedSupplier,
  ProposeSupplierInput,
  SubmitBusinessNeedRequestInput,
} from '@wyatt/procurement';
import type { createFinanceModule } from '@wyatt/finance';
import type {
  CorrectReturnedExpenseClaimInput,
  ExpenseClaim,
  DecideExpenseClaimWorkflowInput,
  ExpenseClaimDetails,
  GetOwnExpenseClaimInput,
  OwnExpenseClaimDetails,
  ReturnExpenseClaimInput,
  SubmitExpenseClaimInput,
} from '@wyatt/finance';
import type { createTimekeepingModule } from '@wyatt/timekeeping';
import type {
  ApproveWorkedShiftCorrectionInput,
  DeclineWorkedShiftCorrectionInput,
  DocumentTimeRecordExceptionInput,
  GetOwnWorkedShiftCorrectionInput,
  GetPendingWorkedShiftCorrectionInput,
  OwnSchedule,
  OwnWorkedShiftCorrection,
  PublishScheduleInput,
  PublishedSchedule,
  RecordWorkedShiftInput,
  RequestWorkedShiftCorrectionInput,
  ReviewOwnScheduleInput,
  TimeRecordExceptionNote,
  WorkedShift,
} from '@wyatt/timekeeping';
import type { createTalentModule } from '@wyatt/talent';
import type {
  LearningAccessBarrierReport,
  LearningCompletion,
  PerformanceObjective,
  PerformanceRecordCorrection,
  PerformanceReviewResponse,
  RecordOwnLearningCompletionInput,
  RecordOwnPerformanceObjectiveInput,
  RecordOwnPerformanceReviewResponseInput,
  RecordPerformanceRecordCorrectionInput,
  ReportOwnLearningAccessBarrierInput,
} from '@wyatt/talent';
import type { APPLY_WORKFLOW_PROFILE_CORRECTION_PERMISSION, createWorkforceModule } from '@wyatt/workforce';
import type {
  ApplyWorkflowEmployeeProfileCorrectionDecisionInput,
  CreateEmployeeProfileInput,
  EmployeeProfile,
  DecideEmployeeProfileCorrectionRequestInput,
  EmployeeProfileCorrectionDecision,
  EmployeeProfileCorrectionRequestOutcome,
  EmployeeProfileCorrectionRequestReview,
  EmployeeProfileCorrectionRequestSubmission,
  EmployeeProfileAccountLink,
  EmployeeSelfProfile,
  EmployeeProfileStatusChange,
  EmployeeProfileStatusChangeInput,
  LinkEmployeeProfileAccountInput,
  SubmitEmployeeProfileCorrectionRequestInput,
} from '@wyatt/workforce';

export interface UnitOfWork {
  readonly transaction: unknown;
  readonly context: ExecutionContext;
  readonly approvalGate?: (input: unknown) => Promise<unknown>;
  readonly workflowApprovalRequest?: (input: ApprovalGateInput) => Promise<void>;
  readonly outbox: (event: unknown) => Promise<void>;
}

export type Operation = (ctx: ExecutionContext, input: unknown, uow: UnitOfWork) => Promise<Result<unknown>>;

export interface ModuleDefinition {
  readonly operations: Readonly<Record<string, Operation>>;
  readonly bootstrapOperations?: Readonly<Record<string, Operation>>;
}

export interface WyattAdapters {
  readonly database: Database;
  readonly modules?: Readonly<Record<string, ModuleDefinition>>;
  readonly approvalGate?: (transaction: unknown, ctx: ExecutionContext, input: ApprovalGateInput) => Promise<ApprovalGateResult>;
  readonly workflowApprovalRequest?: (transaction: unknown, ctx: ExecutionContext, input: ApprovalGateInput) => Promise<void>;
  readonly outbox?: (transaction: unknown, ctx: ExecutionContext, event: unknown) => Promise<void>;
}

export type PublicOperation<T = unknown, I = unknown> = (ctx: ExecutionContext, input: I) => Promise<Result<T>>;
export type PublicBootstrapOperation<T = unknown, I = unknown> = (principal: Principal, input: I) => Promise<Result<T>>;
type OperationRegistry = Readonly<Record<string, Readonly<Record<string, PublicOperation>>>>;
type BootstrapRegistry = Readonly<Record<string, Readonly<Record<string, PublicBootstrapOperation>>>>;

export interface Wyatt {
  readonly modules: OperationRegistry;
  readonly bootstrap: BootstrapRegistry;
}

export interface WyattApplication extends Wyatt {
  readonly modules: Wyatt['modules'] & {
    readonly organization: Readonly<{
      getWorkspace: PublicOperation<Workspace>;
      configureContractorInvitationExpiry: PublicOperation<ContractorInvitationExpiry, ConfigureContractorInvitationExpiryInput>;
      getContractorInvitationExpiry: PublicOperation<ContractorInvitationExpiry>;
    }>;
    readonly onboarding: Readonly<{
      prepareContractorOnboarding: PublicOperation<ContractorOnboardingPreparation, Record<string, never>>;
      issueContractorInvitation: PublicOperation<ContractorInvitation, IssueContractorInvitationInput>;
      resendContractorInvitation: PublicOperation<ContractorInvitation, { readonly invitationId: string }>;
      redeemContractorInvitation: PublicOperation<ContractorInvitationRedemption, { readonly token: string }>;
      startContractorOnboarding: PublicOperation<ContractorOnboarding, StartContractorOnboardingInput>;
      getFormI9Review: PublicOperation<EmployeeI9ReviewStatus, GetEmployeeI9ReviewInput>;
    }>;
    readonly access: Readonly<{
      getContractorMembership: PublicOperation<ContractorMembership>;
    }>;
    readonly recruiting: Readonly<{
      openApprovedRequisition: PublicOperation<Requisition, ApprovedRequisitionInput>;
      getRequisition: PublicOperation<Requisition, { readonly requisitionId: string }>;
      publishVacancy: PublicOperation<PublishedVacancy, PublicationInput>;
      getPublishedVacancy: PublicOperation<PublishedVacancy, { readonly vacancyId: string }>;
      recordShortlistDecision: PublicOperation<ShortlistDecision, ShortlistDecisionInput>;
      recordAssessmentOutcome: PublicOperation<AssessmentDecision, AssessmentDecisionInput>;
      assignAccommodationCoordinator: PublicOperation<AccommodationAssignment, AccommodationAssignmentInput>;
      submitAccommodationRequest: PublicOperation<AccommodationRequest, AccommodationRequestInput>;
      getAccommodationRequest: PublicOperation<AccommodationRequest, { readonly requestId: string }>;
      submitCandidateApplication: PublicOperation<CandidateApplication, SubmitCandidateApplicationInput>;
      recordSelectionDecision: PublicOperation<SelectionDecision, RecordSelectionDecisionInput>;
      createOfferTerms: PublicOperation<OfferTerms, CreateOfferTermsInput>;
      sendOffer: PublicOperation<OfferResponseStatus, SendOfferInput>;
      reviewCandidateOffer: PublicOperation<CandidateOffer, ReviewCandidateOfferInput>;
      respondToOffer: PublicOperation<OfferResponseStatus, RespondToOfferInput>;
      getOfferResponseStatus: PublicOperation<OfferResponseStatus, GetOfferResponseStatusInput>;
      createLegalHold: PublicOperation<RecruitingLegalHold, {
        readonly claimId: string;
        readonly recordType: RecruitingRecordType;
        readonly recordId: string;
      }>;
      releaseLegalHold: PublicOperation<RecruitingLegalHold, { readonly holdId: string }>;
    }>;
    readonly workflow: Readonly<{
      configureApprovalGroup: PublicOperation<ApprovalGroup, ConfigureApprovalGroupInput>;
      configureApprovalPolicy: PublicOperation<ApprovalPolicy, ConfigureApprovalPolicyInput>;
      requestApproval: PublicOperation<readonly PolicyApprovalAssignment[], RequestApprovalInput>;
      listApprovalRequestsForSubject: PublicOperation<readonly ApprovalRequestSummary[], RequestApprovalInput>;
      decideApprovalRequest: PublicOperation<PolicyApprovalAssignment, DecideApprovalRequestInput>;
    }>;
    readonly workforce: Readonly<{
      createEmployeeProfile: PublicOperation<EmployeeProfile, CreateEmployeeProfileInput>;
      linkEmployeeProfileAccount: PublicOperation<EmployeeProfileAccountLink, LinkEmployeeProfileAccountInput>;
      getOwnEmployeeProfile: PublicOperation<EmployeeSelfProfile>;
      submitEmployeeProfileCorrectionRequest: PublicOperation<
        EmployeeProfileCorrectionRequestSubmission,
        SubmitEmployeeProfileCorrectionRequestInput
      >;
      listPendingEmployeeProfileCorrectionRequests: PublicOperation<
        readonly EmployeeProfileCorrectionRequestReview[],
        { readonly profileId: string }
      >;
      decideEmployeeProfileCorrectionRequest: PublicOperation<
        EmployeeProfileCorrectionDecision,
        DecideEmployeeProfileCorrectionRequestInput
      >;
      getOwnEmployeeProfileCorrectionRequest: PublicOperation<
        EmployeeProfileCorrectionRequestOutcome,
        { readonly requestId: string }
      >;
      recordEmployeeProfileStatusChange: PublicOperation<
        EmployeeProfileStatusChange,
        EmployeeProfileStatusChangeInput
      >;
      listEmployeeProfileStatusHistory: PublicOperation<
        readonly EmployeeProfileStatusChange[],
        { readonly profileId: string }
      >;
    }>;
    readonly procurement: Readonly<{
      submitBusinessNeedRequest: PublicOperation<BusinessNeedRequest, SubmitBusinessNeedRequestInput>;
      proposeSupplier: PublicOperation<ProposedSupplier, ProposeSupplierInput>;
    }>;
    readonly finance: Readonly<{
      submitExpenseClaim: PublicOperation<ExpenseClaim, SubmitExpenseClaimInput>;
      getOwnExpenseClaim: PublicOperation<OwnExpenseClaimDetails, GetOwnExpenseClaimInput>;
      getExpenseClaimForReview: PublicOperation<ExpenseClaimDetails, GetOwnExpenseClaimInput>;
      returnExpenseClaim: PublicOperation<ExpenseClaim, ReturnExpenseClaimInput>;
      correctReturnedExpenseClaim: PublicOperation<ExpenseClaim, CorrectReturnedExpenseClaimInput>;
    }>;
    readonly timekeeping: Readonly<{
      recordWorkedShift: PublicOperation<WorkedShift, RecordWorkedShiftInput>;
      getOwnSchedule: PublicOperation<OwnSchedule, ReviewOwnScheduleInput>;
      publishSchedule: PublicOperation<PublishedSchedule, PublishScheduleInput>;
      requestWorkedShiftCorrection: PublicOperation<
        OwnWorkedShiftCorrection,
        RequestWorkedShiftCorrectionInput
      >;
      getOwnWorkedShiftCorrection: PublicOperation<
        OwnWorkedShiftCorrection,
        GetOwnWorkedShiftCorrectionInput
      >;
      getPendingWorkedShiftCorrection: PublicOperation<
        OwnWorkedShiftCorrection,
        GetPendingWorkedShiftCorrectionInput
      >;
      approveWorkedShiftCorrection: PublicOperation<
        OwnWorkedShiftCorrection,
        ApproveWorkedShiftCorrectionInput
      >;
      declineWorkedShiftCorrection: PublicOperation<
        OwnWorkedShiftCorrection,
        DeclineWorkedShiftCorrectionInput
      >;
      documentTimeRecordException: PublicOperation<
        TimeRecordExceptionNote,
        DocumentTimeRecordExceptionInput
      >;
    }>;
    readonly talent: Readonly<{
      recordOwnLearningCompletion: PublicOperation<LearningCompletion, RecordOwnLearningCompletionInput>;
      recordOwnPerformanceObjective: PublicOperation<PerformanceObjective, RecordOwnPerformanceObjectiveInput>;
      recordOwnPerformanceReviewResponse: PublicOperation<
        PerformanceReviewResponse,
        RecordOwnPerformanceReviewResponseInput
      >;
      reportOwnLearningAccessBarrier: PublicOperation<
        LearningAccessBarrierReport,
        ReportOwnLearningAccessBarrierInput
      >;
      recordPerformanceRecordCorrection: PublicOperation<
        PerformanceRecordCorrection,
        RecordPerformanceRecordCorrectionInput
      >;
    }>;
  };
  readonly bootstrap: Wyatt['bootstrap'] & {
    readonly organization: Readonly<{
      createWorkspace: PublicBootstrapOperation<Workspace, CreateWorkspaceInput>;
    }>;
  };
}


export interface WyattApplicationAdapters extends WyattAdapters {
  readonly organizationBaseDomain: string;
  readonly workspaceProfiles?: WorkspaceProfileReader;
}
