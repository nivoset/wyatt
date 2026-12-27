import type { EstablishOrganizationStructureInput, CreateEmployeeProfileInput, CreateContractorProfileInput, GetEmployeeProfileInput, EmployeeProfileStatusChangeInput, UpdateEmployeeProfileAssignmentInput, CorrectEmployeeProfileInput, SubmitEmployeeProfileCorrectionRequestInput, EmployeeProfileCorrectionField, DecideEmployeeProfileCorrectionRequestInput, EmployeeRetentionReviewInput, SubmitEmployeeProfileConflictInput, EmployeeProfileConflictValues, ScheduleFutureEmployeeAssignmentInput } from './index.ts';

export function isEstablishOrganizationStructureInput(value: unknown): value is EstablishOrganizationStructureInput {
  if (typeof value !== 'object' || value === null || Array.isArray(value) || !('organizationUnit' in value) || !('position' in value)) return false;
  const organizationUnit = value.organizationUnit;
  const position = value.position;
  if (typeof organizationUnit !== 'object' || organizationUnit === null || Array.isArray(organizationUnit) || !('name' in organizationUnit) || !('updateOwnerName' in organizationUnit)) return false;
  if (typeof position !== 'object' || position === null || Array.isArray(position) || !('name' in position) || !('updateOwnerName' in position)) return false;
  return typeof organizationUnit.name === 'string' && typeof organizationUnit.updateOwnerName === 'string'
    && typeof position.name === 'string' && typeof position.updateOwnerName === 'string';
}
export function isCreateEmployeeProfileInput(value: unknown): value is CreateEmployeeProfileInput {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const input = value as Record<string, unknown>;
  return typeof input.personId === 'string'
    && typeof input.role === 'string'
    && typeof input.managerId === 'string'
    && (input.workLocation === undefined || typeof input.workLocation === 'string')
    && typeof input.engagementCategory === 'string'
    && typeof input.occupation === 'string'
    && typeof input.jobTitle === 'string';
}

export function isCreateContractorProfileInput(value: unknown): value is CreateContractorProfileInput {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const input = value as Record<string, unknown>;
  return typeof input.personId === 'string'
    && typeof input.workDetails === 'string'
    && typeof input.occupation === 'string';
}

export function isGetEmployeeProfileInput(value: unknown): value is GetEmployeeProfileInput {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    && 'profileId' in value && typeof value.profileId === 'string';
}

export function isEmployeeProfileStatusChangeInput(value: unknown): value is EmployeeProfileStatusChangeInput {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const candidate = value as Record<string, unknown>;
  return typeof candidate.profileId === 'string'
    && candidate.profileId.trim().length > 0
    && candidate.status === 'ended'
    && typeof candidate.effectiveDate === 'string';
}

export function isUpdateEmployeeProfileAssignmentInput(value: unknown): value is UpdateEmployeeProfileAssignmentInput {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const input = value as Record<string, unknown>;
  return typeof input.profileId === 'string'
    && typeof input.managerId === 'string'
    && typeof input.workLocation === 'string';
}

export function isCorrectEmployeeProfileInput(value: unknown): value is CorrectEmployeeProfileInput {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const input = value as Record<string, unknown>;
  return typeof input.profileId === 'string'
    && typeof input.decisionDate === 'string'
    && isDateOnly(input.decisionDate)
    && isCreateEmployeeProfileInput(input.correctedProfile);
}

export function isSubmitEmployeeProfileCorrectionRequestInput(
  value: unknown,
): value is SubmitEmployeeProfileCorrectionRequestInput {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const input = value as Record<string, unknown>;
  return isEmployeeProfileCorrectionField(input.field) && typeof input.proposedValue === 'string';
}

export function isEmployeeProfileCorrectionField(value: unknown): value is EmployeeProfileCorrectionField {
  return value === 'role'
    || value === 'workLocation'
    || value === 'engagementCategory'
    || value === 'occupation'
    || value === 'jobTitle';
}
export function isDecideEmployeeProfileCorrectionRequestInput(
  value: unknown,
): value is DecideEmployeeProfileCorrectionRequestInput {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const input = value as Record<string, unknown>;
  return typeof input.requestId === 'string'
    && input.requestId.trim().length > 0
    && (input.outcome === 'corrected' || input.outcome === 'declined')
    && typeof input.reason === 'string'
    && input.reason.trim().length > 0;
}

export function isGetEmployeeProfileCorrectionRequestInput(value: unknown): value is { readonly requestId: string } {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    && 'requestId' in value && typeof value.requestId === 'string' && value.requestId.trim().length > 0;
}
export function isEmployeeRetentionReviewInput(value: unknown): value is EmployeeRetentionReviewInput {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const input = value as Record<string, unknown>;
  return typeof input.profileId === 'string'
    && typeof input.reviewDate === 'string'
    && isDateOnly(input.reviewDate)
    && typeof input.retentionBasis === 'string'
    && input.retentionBasis.trim().length > 0
    && typeof input.reviewOutcome === 'string'
    && input.reviewOutcome.trim().length > 0;
}
export function isSubmitEmployeeProfileConflictInput(value: unknown): value is SubmitEmployeeProfileConflictInput {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const input = value as Record<string, unknown>;
  return typeof input.profileId === 'string'
    && isEmployeeProfileConflictValues(input.existingValues)
    && typeof input.existingSource === 'string'
    && input.existingSource.trim().length > 0
    && isEmployeeProfileConflictValues(input.proposedValues)
    && typeof input.proposedSource === 'string'
    && input.proposedSource.trim().length > 0;
}

export function isEmployeeProfileConflictValues(value: unknown): value is EmployeeProfileConflictValues {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const values = value as Record<string, unknown>;
  return typeof values.managerId === 'string' && typeof values.workLocation === 'string';
}

export function isGetEmployeeProfileConflictInput(value: unknown): value is { readonly conflictId: string } {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    && 'conflictId' in value && typeof value.conflictId === 'string';
}
export function isScheduleFutureEmployeeAssignmentInput(value: unknown): value is ScheduleFutureEmployeeAssignmentInput {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const input = value as Record<string, unknown>;
  return typeof input.profileId === 'string'
    && typeof input.effectiveDate === 'string'
    && isDateOnly(input.effectiveDate)
    && typeof input.managerId === 'string'
    && typeof input.workLocation === 'string'
    && input.workLocation.trim().length > 0;
}

export function isDateOnly(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}
