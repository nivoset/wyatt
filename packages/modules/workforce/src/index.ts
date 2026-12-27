import type { ExecutionContext, Result } from '@wyatt/kernel';
import type {
  ApplyWorkflowEmployeeProfileCorrectionDecisionInput,
  DecideEmployeeProfileCorrectionRequestInput,
  EmployeeProfileCorrectionField,
  EmployeeProfileCorrectionRequestOutcome,
  SubmitEmployeeProfileCorrectionRequestInput,
} from './application/employee-profile-correction-request.ts';
import type { EmployeeProfileStatusChangeInput } from './application/employee-profile-status-change.ts';

export type {
  EmployeeProfileStatus,
  EmployeeProfileStatusTransition,
} from './domain/employee-profile-status.ts';
export type {
  EmployeeProfileStatusChange,
  EmployeeProfileStatusChangeInput,
} from './application/employee-profile-status-change.ts';
export type { EmployeeSelfProfile } from './application/get-own-employee-profile.ts';
export type { EmployeeProfileAccountLink, LinkEmployeeProfileAccountInput } from './application/link-employee-profile-account.ts';
export type {
  ApplyWorkflowEmployeeProfileCorrectionDecisionInput,
  DecideEmployeeProfileCorrectionRequestInput,
  EmployeeProfileCorrectionDecision,
  EmployeeProfileCorrectionField,
  EmployeeProfileCorrectionRequestOutcome,
  EmployeeProfileCorrectionRequestReview,
  EmployeeProfileCorrectionRequestSubmission,
  SubmitEmployeeProfileCorrectionRequestInput,
} from './application/employee-profile-correction-request.ts';
export { APPLY_WORKFLOW_PROFILE_CORRECTION_PERMISSION } from './application/employee-profile-correction-request.ts';


export interface OrganizationUnit {
  readonly id: string;
  readonly name: string;
  readonly updateOwnerName: string;
}

export interface WorkforcePosition {
  readonly id: string;
  readonly organizationUnitId: string;
  readonly name: string;
  readonly updateOwnerName: string;
}

export interface OrganizationStructure {
  readonly organizationUnit: OrganizationUnit;
  readonly position: WorkforcePosition;
}

export interface OrganizationStructureCollection {
  readonly organizationUnits: readonly OrganizationUnit[];
  readonly positions: readonly WorkforcePosition[];
}

export interface EstablishOrganizationStructureInput {
  readonly organizationUnit: { readonly name: string; readonly updateOwnerName: string };
  readonly position: { readonly name: string; readonly updateOwnerName: string };
}
export interface CreateEmployeeProfileInput {
  readonly personId: string;
  readonly role: string;
  readonly managerId: string;
  readonly workLocation?: string;
  readonly engagementCategory: string;
  readonly occupation: string;
  readonly jobTitle: string;
}

export interface EmployeeProfile extends CreateEmployeeProfileInput {
  readonly id: string;
  readonly organizationId: string;
}

export interface GetEmployeeProfileInput {
  readonly profileId: string;
}

export interface UpdateEmployeeProfileAssignmentInput {
  readonly profileId: string;
  readonly managerId: string;
  readonly workLocation: string;
}

export interface EmployeeProfileAssignmentHistory {
  readonly id: string;
  readonly profileId: string;
  readonly previousManagerId: string;
  readonly previousWorkLocation?: string;
  readonly recordedAt: Date;
}

export interface CorrectEmployeeProfileInput {
  readonly profileId: string;
  readonly decisionDate: string;
  readonly correctedProfile: CreateEmployeeProfileInput;
}

export interface EmployeeProfileCorrectionRecord {
  readonly id: string;
  readonly profileId: string;
  readonly decisionDate: string;
  readonly previousProfile: EmployeeProfile;
  readonly correctedProfile: EmployeeProfile;
  readonly recordedAt: Date;
}
export interface EmployeeRetentionReviewInput {
  readonly profileId: string;
  readonly reviewDate: string;
  readonly retentionBasis: string;
  readonly reviewOutcome: string;
}

export interface EmployeeRetentionReviewRecord extends EmployeeRetentionReviewInput {
  readonly id: string;
  readonly recordedAt: Date;
}
export interface EmployeeProfileConflictValues {
  readonly managerId: string;
  readonly workLocation: string;
}

export interface SubmitEmployeeProfileConflictInput {
  readonly profileId: string;
  readonly existingValues: EmployeeProfileConflictValues;
  readonly existingSource: string;
  readonly proposedValues: EmployeeProfileConflictValues;
  readonly proposedSource: string;
}

export interface EmployeeProfileConflict extends SubmitEmployeeProfileConflictInput {
  readonly id: string;
  readonly recordedAt: Date;
}


export interface ScheduleFutureEmployeeAssignmentInput {
  readonly profileId: string;
  readonly effectiveDate: string;
  readonly managerId: string;
  readonly workLocation: string;
}

export interface FutureEmployeeAssignment extends ScheduleFutureEmployeeAssignmentInput {
  readonly id: string;
  readonly recordedAt: Date;
}
export interface CreateContractorProfileInput {
  readonly personId: string;
  readonly workDetails: string;
  readonly occupation: string;
}

export interface ContractorProfile extends CreateContractorProfileInput {
  readonly id: string;
  readonly organizationId: string;
  readonly engagementCategory: 'contractor';
  readonly legalClassification: null;
  readonly classificationReviewStatus: 'pending';
}

export interface ContractorClassificationReview {
  readonly id: string;
  readonly profileId: string;
  readonly status: 'pending';
}

export interface WorkforceUnitOfWork {
  readonly transaction: unknown;
  readonly context: ExecutionContext;
  readonly approvalGate?: (input: unknown) => Promise<unknown>;
  readonly outbox?: (event: unknown) => Promise<void>;
  readonly workflowApprovalRequest?: (input: { readonly action: string; readonly subjectId: string }) => Promise<void>;
}

export interface WorkforceModule {
  readonly operations: Readonly<Record<string, (ctx: ExecutionContext, input: unknown, uow: WorkforceUnitOfWork) => Promise<Result<unknown>>>>;
}


export { createWorkforceModule } from './module.ts';
