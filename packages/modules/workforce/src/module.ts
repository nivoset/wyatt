import { err, type ExecutionContext, type Result } from '@wyatt/kernel';
import type { DatabaseTransaction } from '@wyatt/db';
import { establishOrganizationStructure as establish, listOrganizationStructure as list } from './application/establish-organization-structure.ts';
import { createEmployeeProfile as createProfile } from './application/create-employee-profile.ts';
import { PostgresOrganizationStructureRepository } from './infrastructure/postgres-organization-structure-repository.ts';
import { PostgresEmployeeProfileRepository } from './infrastructure/postgres-employee-profile-repository.ts';
import {
  createContractorProfile as createContractor,
  listPendingContractorClassificationReviews as listPendingContractorReviews,
} from './application/create-contractor-profile.ts';
import { PostgresContractorProfileRepository } from './infrastructure/postgres-contractor-profile-repository.ts';
import { getEmployeeProfile as getProfile } from './application/get-employee-profile.ts';
import {
  listEmployeeProfileAssignmentHistory as listAssignmentHistory,
  updateEmployeeProfileAssignment as updateAssignment,
} from './application/employee-assignment.ts';
import {
  correctEmployeeProfile as correctProfile,
  listEmployeeProfileCorrectionHistory as listCorrectionHistory,
} from './application/employee-correction.ts';
import { reviewEmployeeRecordRetention as reviewRetention } from './application/employee-retention-review.ts';
import {
  getEmployeeProfileConflict as getProfileConflict,
  submitEmployeeProfileConflict as submitProfileConflict,
} from './application/employee-profile-conflict.ts';
import {
  listFutureEmployeeAssignments as listFutureAssignments,
  scheduleFutureEmployeeAssignment as scheduleFutureAssignment,
} from './application/future-employee-assignment.ts';
import { linkEmployeeProfileAccount as linkProfileAccount } from './application/link-employee-profile-account.ts';
import { PostgresEmployeeProfileAccountRepository } from './infrastructure/postgres-employee-profile-account-repository.ts';
import { getOwnEmployeeProfile as getOwnProfile } from './application/get-own-employee-profile.ts';
import {
  applyWorkflowEmployeeProfileCorrectionDecision as applyWorkflowCorrectionDecision,
  decideEmployeeProfileCorrectionRequest as decideCorrectionRequest,
  getOwnEmployeeProfileCorrectionRequest as getOwnCorrectionRequest,
  listPendingEmployeeProfileCorrectionRequests as listPendingCorrectionRequests,
  submitEmployeeProfileCorrectionRequest as submitCorrectionRequest,
  type ApplyWorkflowEmployeeProfileCorrectionDecisionInput,
  type DecideEmployeeProfileCorrectionRequestInput,
  type EmployeeProfileCorrectionField,
  type EmployeeProfileCorrectionRequestOutcome,
  type SubmitEmployeeProfileCorrectionRequestInput,
} from './application/employee-profile-correction-request.ts';
import {
  listEmployeeProfileStatusHistory as listProfileStatusHistory,
  recordEmployeeProfileStatusChange as recordProfileStatusChange,
  type EmployeeProfileStatusChangeInput,
} from './application/employee-profile-status-change.ts';
import { PostgresEmployeeProfileStatusRepository } from './infrastructure/postgres-employee-profile-status-repository.ts';

import type {
  CorrectEmployeeProfileInput,
  CreateContractorProfileInput,
  CreateEmployeeProfileInput,
  EmployeeProfileConflictValues,
  EmployeeRetentionReviewInput,
  EstablishOrganizationStructureInput,
  GetEmployeeProfileInput,
  ScheduleFutureEmployeeAssignmentInput,
  SubmitEmployeeProfileConflictInput,
  UpdateEmployeeProfileAssignmentInput,
  WorkforceModule,
  WorkforceUnitOfWork,
} from './index.ts';
import { isEstablishOrganizationStructureInput, isCreateEmployeeProfileInput, isCreateContractorProfileInput, isGetEmployeeProfileInput, isEmployeeProfileStatusChangeInput, isUpdateEmployeeProfileAssignmentInput, isCorrectEmployeeProfileInput, isSubmitEmployeeProfileCorrectionRequestInput, isEmployeeProfileCorrectionField, isDecideEmployeeProfileCorrectionRequestInput, isGetEmployeeProfileCorrectionRequestInput, isEmployeeRetentionReviewInput, isSubmitEmployeeProfileConflictInput, isEmployeeProfileConflictValues, isGetEmployeeProfileConflictInput, isScheduleFutureEmployeeAssignmentInput, isDateOnly } from './validation.ts';

export function createWorkforceModule(): WorkforceModule {
  return {
    operations: {
      establishOrganizationStructure: async (context, input, uow) => {
        if (!isEstablishOrganizationStructureInput(input)) return err({ code: 'invalid_input' });
        return establish(context, input, new PostgresOrganizationStructureRepository(uow.transaction as DatabaseTransaction));
      },
      listOrganizationStructure: async (context, _input, uow) =>
        list(context, new PostgresOrganizationStructureRepository(uow.transaction as DatabaseTransaction)),
      createEmployeeProfile: async (context, input, uow) => {
        if (!isCreateEmployeeProfileInput(input)) return err({ code: 'invalid_input' });
        return createProfile(context, input, new PostgresEmployeeProfileRepository(uow.transaction as DatabaseTransaction));
      },
      getEmployeeProfile: async (context, input, uow) => {
        if (!isGetEmployeeProfileInput(input)) return err({ code: 'invalid_input' });
        return getProfile(context, input.profileId, new PostgresEmployeeProfileRepository(uow.transaction as DatabaseTransaction));
      },
      updateEmployeeProfileAssignment: async (context, input, uow) => {
        if (!isUpdateEmployeeProfileAssignmentInput(input)) return err({ code: 'invalid_input' });
        return updateAssignment(context, input, new PostgresEmployeeProfileRepository(uow.transaction as DatabaseTransaction));
      },
      listEmployeeProfileAssignmentHistory: async (context, input, uow) => {
        if (!isGetEmployeeProfileInput(input)) return err({ code: 'invalid_input' });
        return listAssignmentHistory(context, input.profileId, new PostgresEmployeeProfileRepository(uow.transaction as DatabaseTransaction));
      },
      correctEmployeeProfile: async (context, input, uow) => {
        if (!isCorrectEmployeeProfileInput(input)) return err({ code: 'invalid_input' });
        return correctProfile(context, input, new PostgresEmployeeProfileRepository(uow.transaction as DatabaseTransaction));
      },
      listEmployeeProfileCorrectionHistory: async (context, input, uow) => {
        if (!isGetEmployeeProfileInput(input)) return err({ code: 'invalid_input' });
        return listCorrectionHistory(context, input.profileId, new PostgresEmployeeProfileRepository(uow.transaction as DatabaseTransaction));
      },
      reviewEmployeeRecordRetention: async (context, input, uow) => {
        if (!isEmployeeRetentionReviewInput(input)) return err({ code: 'invalid_input' });
        return reviewRetention(context, input, new PostgresEmployeeProfileRepository(uow.transaction as DatabaseTransaction));
      },
      submitEmployeeProfileConflict: async (context, input, uow) => {
        if (!isSubmitEmployeeProfileConflictInput(input)) return err({ code: 'invalid_input' });
        return submitProfileConflict(context, input, new PostgresEmployeeProfileRepository(uow.transaction as DatabaseTransaction));
      },
      getEmployeeProfileConflict: async (context, input, uow) => {
        if (!isGetEmployeeProfileConflictInput(input)) return err({ code: 'invalid_input' });
        return getProfileConflict(context, input.conflictId, new PostgresEmployeeProfileRepository(uow.transaction as DatabaseTransaction));
      },
      scheduleFutureEmployeeAssignment: async (context, input, uow) => {
        if (!isScheduleFutureEmployeeAssignmentInput(input)) return err({ code: 'invalid_input' });
        return scheduleFutureAssignment(context, input, new PostgresEmployeeProfileRepository(uow.transaction as DatabaseTransaction));
      },
      listFutureEmployeeAssignments: async (context, input, uow) => {
        if (!isGetEmployeeProfileInput(input)) return err({ code: 'invalid_input' });
        return listFutureAssignments(context, input.profileId, new PostgresEmployeeProfileRepository(uow.transaction as DatabaseTransaction));
      },
      recordEmployeeProfileStatusChange: async (context, input, uow) => {
        if (!isEmployeeProfileStatusChangeInput(input)) return err({ code: 'invalid_input' });
        return recordProfileStatusChange(
          context,
          input,
          new PostgresEmployeeProfileStatusRepository(uow.transaction as DatabaseTransaction),
        );
      },
      listEmployeeProfileStatusHistory: async (context, input, uow) => {
        if (!isGetEmployeeProfileInput(input)) return err({ code: 'invalid_input' });
        return listProfileStatusHistory(
          context,
          input.profileId,
          new PostgresEmployeeProfileStatusRepository(uow.transaction as DatabaseTransaction),
        );
      },
      linkEmployeeProfileAccount: async (context, input, uow) =>
        linkProfileAccount(context, input, new PostgresEmployeeProfileAccountRepository(uow.transaction as DatabaseTransaction)),
      getOwnEmployeeProfile: async (context, _input, uow) =>
        getOwnProfile(context, new PostgresEmployeeProfileRepository(uow.transaction as DatabaseTransaction)),
      submitEmployeeProfileCorrectionRequest: async (context, input, uow) => {
        if (!isSubmitEmployeeProfileCorrectionRequestInput(input)) return err({ code: 'invalid_input' });
        const repository = new PostgresEmployeeProfileRepository(uow.transaction as DatabaseTransaction);
        return submitCorrectionRequest(context, input, repository, repository, uow.workflowApprovalRequest);
      },
      listPendingEmployeeProfileCorrectionRequests: async (context, input, uow) => {
        if (!isGetEmployeeProfileInput(input)) return err({ code: 'invalid_input' });
        return listPendingCorrectionRequests(
          context,
          input.profileId,
          new PostgresEmployeeProfileRepository(uow.transaction as DatabaseTransaction),
        );
      },
      decideEmployeeProfileCorrectionRequest: async (context, input, uow) => {
        if (!isDecideEmployeeProfileCorrectionRequestInput(input)) return err({ code: 'invalid_input' });
        return decideCorrectionRequest(
          context,
          input,
          new PostgresEmployeeProfileRepository(uow.transaction as DatabaseTransaction),
        );
      },
      applyWorkflowEmployeeProfileCorrectionDecision: async (context, input, uow) =>
        applyWorkflowCorrectionDecision(
          context,
          input,
          new PostgresEmployeeProfileRepository(uow.transaction as DatabaseTransaction),
        ),
      getOwnEmployeeProfileCorrectionRequest: async (context, input, uow) => {
        if (!isGetEmployeeProfileCorrectionRequestInput(input)) return err({ code: 'invalid_input' });
        const repository = new PostgresEmployeeProfileRepository(uow.transaction as DatabaseTransaction);
        return getOwnCorrectionRequest(context, input.requestId, repository, repository);
      },
      createContractorProfile: async (context, input, uow) => {
        if (!isCreateContractorProfileInput(input)) return err({ code: 'invalid_input' });
        return createContractor(context, input, new PostgresContractorProfileRepository(uow.transaction as DatabaseTransaction));
      },
      listPendingContractorClassificationReviews: async (context, _input, uow) =>
        listPendingContractorReviews(context, new PostgresContractorProfileRepository(uow.transaction as DatabaseTransaction)),
    },
  };
}

