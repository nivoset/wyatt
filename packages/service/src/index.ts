import type { ExecutionContext, OrganizationId, Principal, Result } from '@wyatt/kernel';
import { CONTRACTOR_MEMBERSHIP_GRANT_PERMISSION, createAccessModule } from '@wyatt/access';
import type { ContractorMembership, RecordContractorMembershipFromInvitationInput } from '@wyatt/access/contracts';
import type { Database, DatabaseTransaction } from '@wyatt/db';
import { createOrganizationModule } from '@wyatt/organization';
import type { ConfigureContractorInvitationExpiryInput, ContractorInvitationExpiry, CreateWorkspaceInput, Workspace } from '@wyatt/organization/contracts';
import { createOnboardingModule } from '@wyatt/onboarding';
import type { ContractorOnboardingPreparation, ContractingBusinessIdentity, IssueContractorInvitationInput, ContractorInvitation, ContractorInvitationRedemption, RecordContractingBusinessIdentityInput, WorkspaceAdministratorReader, ContractorInvitationExpiryReader, WorkspaceProfileReader, EmployeeI9ReviewStatus, GetEmployeeI9ReviewInput, RecordEmployeeI9ReviewInput, RecordEmployeeI9ReviewOutput, ContractorOnboarding, StartContractorOnboardingInput } from '@wyatt/onboarding';
import { createRecruitingModule, RECRUITING_RECORD_PURGE_PERMISSION, RECRUITING_RETENTION_PURGE_JOB_NAME } from '@wyatt/recruiting';
import type { AccommodationAssignment, AccommodationAssignmentInput, AccommodationRequest, AccommodationRequestInput, ApprovedRequisitionInput, AssessmentDecision, AssessmentDecisionInput, CandidateApplication, CandidateOffer, CreateOfferTermsInput, GetOfferResponseStatusInput, OfferResponseStatus, OfferTerms, PublicationInput, PublishedVacancy, RecordSelectionDecisionInput, Requisition, RespondToOfferInput, ReviewCandidateOfferInput, SelectionDecision, SendOfferInput, ShortlistDecision, ShortlistDecisionInput, SubmitCandidateApplicationInput, RecruitingLegalHold, RecruitingRecordPurgeResult, RecruitingRecordType } from '@wyatt/recruiting';
import { createApprovalRequestForSubject, createWorkflowModule, getApprovalGate } from '@wyatt/workflow';
import type { ApprovalGateInput, ApprovalGateResult, ApprovalRequestSummary, ApprovalGroup, ApprovalPolicy, ConfigureApprovalGroupInput, ConfigureApprovalPolicyInput, DecideApprovalRequestInput, PolicyApprovalAssignment, RequestApprovalInput } from '@wyatt/workflow';
import { createProcurementModule } from '@wyatt/procurement';
import type {
  BusinessNeedRequest,
  ProposedSupplier,
  ProposeSupplierInput,
  SubmitBusinessNeedRequestInput,
} from '@wyatt/procurement';
import { createFinanceModule } from '@wyatt/finance';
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
import { createTimekeepingModule } from '@wyatt/timekeeping';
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
import { createTalentModule } from '@wyatt/talent';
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
import { APPLY_WORKFLOW_PROFILE_CORRECTION_PERMISSION, createWorkforceModule } from '@wyatt/workforce';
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

export type * from './types.ts';
import type { WyattApplication, WyattApplicationAdapters, WyattAdapters } from './types.ts';


export function createWyattApplication(adapters: WyattApplicationAdapters): WyattApplication {
  if (adapters.modules?.organization) {
    throw new Error('organization is registered by createWyattApplication');
  }
  if (adapters.modules?.onboarding) {
    throw new Error('onboarding is registered by createWyattApplication');
  }
  if (adapters.modules?.procurement) {
    throw new Error('procurement is registered by createWyattApplication');
  }
  if (adapters.modules?.finance) {
    throw new Error('finance is registered by createWyattApplication');
  }
  if (adapters.modules?.recruiting) {
    throw new Error('recruiting is registered by createWyattApplication');
  }
  if (adapters.modules?.timekeeping) {
    throw new Error('timekeeping is registered by createWyattApplication');
  }
  if (adapters.modules?.access) {
    throw new Error('access is registered by createWyattApplication');
  }
  if (adapters.modules?.workforce) {
    throw new Error('workforce is registered by createWyattApplication');
  }
  if (adapters.modules?.talent) {
    throw new Error('talent is registered by createWyattApplication');
  }
  if (adapters.modules?.workflow) {
    throw new Error('workflow is registered by createWyattApplication');
  }
  const { organizationBaseDomain, workspaceProfiles, ...wyattAdapters } = adapters;
  const organization = createOrganizationModule({ baseDomain: organizationBaseDomain });
  const access = createAccessModule();
  const recruiting = createRecruitingModule();
  const workflow = createWorkflowModule();
  const workforce = createWorkforceModule();
  const procurement = createProcurementModule();
  const finance = createFinanceModule();
  const timekeeping = createTimekeepingModule();
  const talent = createTalentModule();
  const workspaceAdministrator: WorkspaceAdministratorReader = {
    isInitialAdministrator: async (context, transaction) => {
      const result = await organization.operations.getWorkspace(context, {}, { context, transaction: transaction as DatabaseTransaction });
      return result.ok && (result.value as Workspace).isInitialAdministrator;
    },
  };
  const invitationExpiry: ContractorInvitationExpiryReader = {
    getConfiguredExpiryDays: async (context, transaction) => {
      const result = await organization.operations.getContractorInvitationExpiry(context, {}, { context, transaction: transaction as DatabaseTransaction });
      if (result.ok) return (result.value as ContractorInvitationExpiry).expiryDays;
      if (result.error.code === 'not_found') return undefined;
      throw new Error(`Could not read contractor invitation expiry: ${result.error.code}`);
    },
  };
  return createWyatt({
    ...wyattAdapters,
    approvalGate: wyattAdapters.approvalGate ?? ((transaction, context, input) => getApprovalGate(transaction, context, input)),
    workflowApprovalRequest: wyattAdapters.workflowApprovalRequest ?? (async (transaction, context, input) => {
      const result = await createApprovalRequestForSubject(transaction, context, input);
      if (!result.ok) throw new Error(`Could not create workflow approval request: ${result.error.code}`);
    }),
    modules: {
      ...adapters.modules,
      organization,
      onboarding: createOnboardingModule({ workspaceAdministrator, invitationExpiry, workspaceProfiles }),
      access,
      recruiting,
      procurement,
      finance,
      timekeeping,
      talent,
      workforce,
      workflow,
    },
  }) as WyattApplication;
}

export { CONTRACTOR_MEMBERSHIP_GRANT_PERMISSION };
export { RECRUITING_RECORD_PURGE_PERMISSION, RECRUITING_RETENTION_PURGE_JOB_NAME };

export function purgeRecruitingRecordFromRetentionWorker(
  context: ExecutionContext,
  input: { readonly recordType: RecruitingRecordType; readonly recordId: string; readonly jobId: string },
  transaction: unknown,
): Promise<Result<RecruitingRecordPurgeResult>> {
  const workerContext: ExecutionContext = {
    ...context,
    principal: { ...context.principal, permissions: [RECRUITING_RECORD_PURGE_PERMISSION] },
  };
  return createRecruitingModule().operations.purgeRecruitingRecord(workerContext, input, { transaction }) as Promise<Result<RecruitingRecordPurgeResult>>;
}

export function recordContractorMembershipFromInvitation(
  context: ExecutionContext,
  input: RecordContractorMembershipFromInvitationInput,
  transaction: unknown,
): Promise<Result<ContractorMembership>> {
  return createAccessModule().operations.recordContractorMembershipFromInvitation(context, input, { transaction });
}
export function applyWorkflowApprovalDecisionToWorkforce(
  context: ExecutionContext,
  input: ApplyWorkflowEmployeeProfileCorrectionDecisionInput,
  transaction: unknown,
): Promise<Result<unknown>> {
  const workerContext: ExecutionContext = {
    ...context,
    principal: {
      ...context.principal,
      permissions: [APPLY_WORKFLOW_PROFILE_CORRECTION_PERMISSION],
    },
  };
  return createWorkforceModule().operations.applyWorkflowEmployeeProfileCorrectionDecision(
    workerContext,
    input,
    { transaction, context: workerContext },
  );
}
export function applyWorkflowApprovalDecisionToFinance(
  context: ExecutionContext,
  input: DecideExpenseClaimWorkflowInput,
  transaction: unknown,
): Promise<Result<unknown>> {
  const workerContext: ExecutionContext = {
    ...context,
    principal: { ...context.principal, permissions: ['finance.expense.workflow.decide'] },
  };
  return createFinanceModule().operations.decideExpenseClaimWorkflow(workerContext, input, { transaction });
}


import { createWyatt } from './registry.ts';
export { createWyatt };
