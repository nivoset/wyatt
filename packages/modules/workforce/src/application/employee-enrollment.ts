import { err, ok, type ExecutionContext, type Result } from '@wyatt/kernel';
import { isDateOnly } from '../domain/employee-profile-status.ts';
import { UUID, readText, readOptions, readElectionTerms, readLifeEventRules } from './employee-enrollment-validation.ts';
import type {
  EmployeeEnrollment,
  EmployeeEnrollmentDeadlineNotice,
  EmployeeEnrollmentElection,
  EmployeeEnrollmentElectionCorrectionView,
  EmployeeEnrollmentLifeEventReport,
  EmployeeEnrollmentRepository,
} from './employee-enrollment-contracts.ts';

export * from './employee-enrollment-contracts.ts';

export async function publishEmployeeEnrollment(
  context: ExecutionContext,
  input: unknown,
  repository: EmployeeEnrollmentRepository,
): Promise<Result<string>> {
  if (context.principal.kind !== 'user' || !context.principal.permissions.includes('workforce.employee_enrollment.publish')) {
    return err({ code: 'forbidden' });
  }
  if (!input || typeof input !== 'object') return err({ code: 'invalid_input' });
  const values = input as Record<string, unknown>;
  const { employeeProfileId, opensOn, electionDeadline, amendsEnrollmentId } = values;
  if (amendsEnrollmentId !== undefined) {
    if (!context.principal.permissions.includes('workforce.employee_enrollment.amend_plan_terms')) {
      return err({ code: 'forbidden' });
    }
    if (typeof amendsEnrollmentId !== 'string' || !UUID.test(amendsEnrollmentId)) {
      return err({ code: 'invalid_input' });
    }
  }
  const planName = readText(values.planName);
  const planDocumentReference = readText(values.planDocumentReference);
  const eligibilityTerms = readText(values.eligibilityTerms);
  const options = readOptions(values.options);
  const electionTerms = readElectionTerms(values.electionTerms);
  const lifeEventRules = readLifeEventRules(values.lifeEventRules);

  if (typeof employeeProfileId !== 'string' || !UUID.test(employeeProfileId)
    || typeof opensOn !== 'string' || !isDateOnly(opensOn) || opensOn.startsWith('0000')
    || typeof electionDeadline !== 'string' || !isDateOnly(electionDeadline) || electionDeadline < opensOn
    || (values.electionTerms !== undefined && !electionTerms)
    || (values.lifeEventRules !== undefined && !lifeEventRules)
    || !planName || !planDocumentReference || !eligibilityTerms || !options) return err({ code: 'invalid_input' });

  const enrollmentId = await repository.publish(context, {
    employeeProfileId, opensOn, electionDeadline, planName, planDocumentReference, eligibilityTerms, options, electionTerms, lifeEventRules, amendsEnrollmentId,
  });
  return enrollmentId ? ok(enrollmentId) : err({ code: 'not_found' });
}

export async function getOwnEmployeeEnrollment(
  context: ExecutionContext,
  input: unknown,
  repository: EmployeeEnrollmentRepository,
): Promise<Result<EmployeeEnrollment>> {
  if (context.principal.kind !== 'user') return err({ code: 'forbidden' });
  const id = input && typeof input === 'object' && 'enrollmentId' in input ? input.enrollmentId : undefined;
  if (typeof id !== 'string' || !UUID.test(id)) return err({ code: 'invalid_input' });
  const enrollment = await repository.findOwn(context, id);
  return enrollment ? ok(enrollment) : err({ code: 'not_found' });
}

export async function submitEmployeeEnrollmentElection(
  context: ExecutionContext,
  input: unknown,
  repository: EmployeeEnrollmentRepository,
): Promise<Result<EmployeeEnrollmentElection>> {
  if (context.principal.kind !== 'user') return err({ code: 'forbidden' });
  if (!input || typeof input !== 'object') return err({ code: 'invalid_input' });
  const values = input as Record<string, unknown>;
  const enrollmentId = values.enrollmentId;
  const optionCode = readText(values.optionCode);
  if (typeof enrollmentId !== 'string' || !UUID.test(enrollmentId) || !optionCode) {
    return err({ code: 'invalid_input' });
  }
  const election = await repository.elect(context, { enrollmentId, optionCode });
  if (election) return ok(election);

  const enrollment = await repository.findOwn(context, enrollmentId);
  if (enrollment?.electionTerms && context.now.toISOString().slice(0, 10) > enrollment.electionDeadline) {
    const exceptionReview = enrollment.electionTerms.lateElectionPolicy === 'exception_review';
    return err({
      code: 'conflict',
      details: {
        reason: 'deadline_passed',
        electionDeadline: enrollment.electionDeadline,
        availability: exceptionReview ? 'authorized_exception_review_required' : 'unavailable',
        ...(exceptionReview ? { nextAction: 'contact_plan_administrator' } : {}),
      },
    });
  }
  return err({ code: 'conflict' });
}

export async function getOwnEmployeeEnrollmentElection(
  context: ExecutionContext,
  input: unknown,
  repository: EmployeeEnrollmentRepository,
): Promise<Result<EmployeeEnrollmentElection>> {
  if (context.principal.kind !== 'user') return err({ code: 'forbidden' });
  const id = input && typeof input === 'object' && 'electionId' in input ? input.electionId : undefined;
  if (typeof id !== 'string' || !UUID.test(id)) return err({ code: 'invalid_input' });
  const election = await repository.findOwnElection(context, id);
  return election ? ok(election) : err({ code: 'not_found' });
}

export async function reportEmployeeEnrollmentLifeEvent(
  context: ExecutionContext,
  input: unknown,
  repository: EmployeeEnrollmentRepository,
): Promise<Result<EmployeeEnrollmentLifeEventReport>> {
  if (context.principal.kind !== 'user') return err({ code: 'forbidden' });
  if (!input || typeof input !== 'object') return err({ code: 'invalid_input' });
  const { enrollmentId, occurredOn, eventCode: value } = input as Record<string, unknown>;
  const eventCode = readText(value);
  if (typeof enrollmentId !== 'string' || !UUID.test(enrollmentId) || !eventCode
    || typeof occurredOn !== 'string' || !isDateOnly(occurredOn) || occurredOn.startsWith('0000')
    || occurredOn > context.now.toISOString().slice(0, 10)) return err({ code: 'invalid_input' });

  const report = await repository.reportLifeEvent(context, { enrollmentId, occurredOn, eventCode });
  return report ? ok(report) : err({ code: 'conflict' });
}

export async function getOwnEmployeeEnrollmentLifeEvent(
  context: ExecutionContext,
  input: unknown,
  repository: EmployeeEnrollmentRepository,
): Promise<Result<EmployeeEnrollmentLifeEventReport>> {
  if (context.principal.kind !== 'user') return err({ code: 'forbidden' });
  const id = input && typeof input === 'object' && 'reportId' in input ? input.reportId : undefined;
  if (typeof id !== 'string' || !UUID.test(id)) return err({ code: 'invalid_input' });
  const report = await repository.findOwnLifeEvent(context, id);
  return report ? ok(report) : err({ code: 'not_found' });
}

export async function requestEmployeeEnrollmentElectionCorrection(
  context: ExecutionContext,
  input: unknown,
  repository: EmployeeEnrollmentRepository,
): Promise<Result<true>> {
  if (context.principal.kind !== 'user' || !context.principal.permissions.includes('workforce.employee_enrollment.correction.request')) {
    return err({ code: 'forbidden' });
  }
  if (!input || typeof input !== 'object') return err({ code: 'invalid_input' });
  const { electionId, requiredInformation: value, responseDeadline } = input as Record<string, unknown>;
  const requiredInformation = readText(value);
  if (typeof electionId !== 'string' || !UUID.test(electionId) || !requiredInformation) return err({ code: 'invalid_input' });
  if (responseDeadline !== undefined && (
    typeof responseDeadline !== 'string' || !isDateOnly(responseDeadline) || responseDeadline < context.now.toISOString().slice(0, 10)
  )) return err({ code: 'invalid_input' });

  const requested = await repository.requestElectionCorrection(context, { electionId, requiredInformation, responseDeadline });
  return requested ? ok(true) : err({ code: 'conflict' });
}

export async function getOwnEmployeeEnrollmentElectionCorrection(
  context: ExecutionContext,
  input: unknown,
  repository: EmployeeEnrollmentRepository,
): Promise<Result<EmployeeEnrollmentElectionCorrectionView>> {
  if (context.principal.kind !== 'user') return err({ code: 'forbidden' });
  const electionId = input && typeof input === 'object' && 'electionId' in input ? input.electionId : undefined;
  if (typeof electionId !== 'string' || !UUID.test(electionId)) return err({ code: 'invalid_input' });
  const election = await repository.findOwnElectionCorrection(context, electionId);
  return election ? ok(election) : err({ code: 'not_found' });
}

export async function issueEmployeeEnrollmentDeadlineNotice(
  context: ExecutionContext,
  input: unknown,
  repository: EmployeeEnrollmentRepository,
): Promise<Result<true>> {
  if (context.principal.kind !== 'user' || !context.principal.permissions.includes('workforce.employee_enrollment.notice.issue')) {
    return err({ code: 'forbidden' });
  }
  if (!input || typeof input !== 'object') return err({ code: 'invalid_input' });
  const { enrollmentId, contactPath: contact, employerInstructions: instructions } = input as Record<string, unknown>;
  const contactPath = readText(contact);
  const employerInstructions = readText(instructions);
  if (typeof enrollmentId !== 'string' || !UUID.test(enrollmentId) || !contactPath || !employerInstructions) {
    return err({ code: 'invalid_input' });
  }
  const issued = await repository.issueDeadlineNotice(context, { enrollmentId, contactPath, employerInstructions });
  return issued ? ok(true) : err({ code: 'conflict' });
}

export async function getOwnEmployeeEnrollmentDeadlineNotice(
  context: ExecutionContext,
  input: unknown,
  repository: EmployeeEnrollmentRepository,
): Promise<Result<EmployeeEnrollmentDeadlineNotice>> {
  if (context.principal.kind !== 'user') return err({ code: 'forbidden' });
  const id = input && typeof input === 'object' && 'enrollmentId' in input ? input.enrollmentId : undefined;
  if (typeof id !== 'string' || !UUID.test(id)) return err({ code: 'invalid_input' });

  const notice = await repository.findOwnDeadlineNotice(context, id);
  if (!notice) return err({ code: 'not_found' });
  const enrollment = await repository.findOwn(context, id);
  if (!enrollment) return err({ code: 'not_found' });
  const { enrollmentId, ...planRules } = enrollment;
  const { issuedAt, ...employerWorkflow } = notice;
  return ok({ enrollmentId, planRules, employerWorkflow, issuedAt });
}
