import type { ExecutionContext } from '@wyatt/kernel';

export interface EnrollmentOption {
  readonly code: string;
  readonly label: string;
  readonly coverageDescription: string;
  readonly dependentEvidenceRequirement?: string;
}

export interface ElectionTerms {
  readonly effectiveOn: string;
  readonly confirmationRequired: boolean;
  readonly lateElectionPolicy?: 'closed' | 'exception_review';
}

export interface LifeEventRule {
  readonly eventCode: string;
  readonly reportingWindowDays: number;
  readonly evidenceRequirements: readonly string[];
}

export interface EnrollmentPlanTerms {
  readonly planName: string;
  readonly planDocumentReference: string;
  readonly eligibilityTerms: string;
  readonly options: readonly EnrollmentOption[];
  readonly opensOn: string;
  readonly electionDeadline: string;
  readonly electionTerms?: ElectionTerms;
  readonly lifeEventRules?: readonly LifeEventRule[];
}

export interface PublishEmployeeEnrollmentInput extends EnrollmentPlanTerms {
  readonly employeeProfileId: string;
  readonly amendsEnrollmentId?: string;
}

export interface EmployeeEnrollment extends EnrollmentPlanTerms {
  readonly enrollmentId: string;
}

export interface SubmitEmployeeEnrollmentElectionInput {
  readonly enrollmentId: string;
  readonly optionCode: string;
}

export interface EmployeeEnrollmentElection extends SubmitEmployeeEnrollmentElectionInput {
  readonly electionId: string;
  readonly effectiveOn: string;
  readonly submittedAt: Date;
  readonly status: 'recorded' | 'pending_confirmation';
}

export interface ReportEmployeeEnrollmentLifeEventInput {
  readonly enrollmentId: string;
  readonly eventCode: string;
  readonly occurredOn: string;
}

export interface EmployeeEnrollmentLifeEventReport extends ReportEmployeeEnrollmentLifeEventInput {
  readonly reportId: string;
  readonly reportingDeadline: string;
  readonly evidenceRequirements: readonly string[];
  readonly status: 'pending_eligibility_review';
  readonly reviewBasis: 'plan_and_applicable_law';
}

export interface RequestEmployeeEnrollmentElectionCorrectionInput {
  readonly electionId: string;
  readonly requiredInformation: string;
  readonly responseDeadline?: string;
}

export interface EmployeeEnrollmentElectionCorrectionView {
  readonly originalElection: EmployeeEnrollmentElection;
  readonly correction?: {
    readonly status: 'correction_requested';
    readonly requiredInformation: string;
    readonly responseDeadline?: string;
  };
}

export interface IssueEmployeeEnrollmentDeadlineNoticeInput {
  readonly enrollmentId: string;
  readonly contactPath: string;
  readonly employerInstructions: string;
}

export interface EmployeeEnrollmentDeadlineNotice {
  readonly enrollmentId: string;
  readonly planRules: EnrollmentPlanTerms;
  readonly employerWorkflow: {
    readonly contactPath: string;
    readonly instructions: string;
  };
  readonly issuedAt: Date;
}

export interface EmployeeEnrollmentRepository {
  publish(context: ExecutionContext, input: PublishEmployeeEnrollmentInput): Promise<string | undefined>;
  elect(context: ExecutionContext, input: SubmitEmployeeEnrollmentElectionInput): Promise<EmployeeEnrollmentElection | undefined>;
  requestElectionCorrection(context: ExecutionContext, input: RequestEmployeeEnrollmentElectionCorrectionInput): Promise<boolean>;
  findOwnElectionCorrection(context: ExecutionContext, electionId: string): Promise<EmployeeEnrollmentElectionCorrectionView | undefined>;
  findOwnElection(context: ExecutionContext, electionId: string): Promise<EmployeeEnrollmentElection | undefined>;
  reportLifeEvent(context: ExecutionContext, input: ReportEmployeeEnrollmentLifeEventInput): Promise<EmployeeEnrollmentLifeEventReport | undefined>;
  findOwnLifeEvent(context: ExecutionContext, reportId: string): Promise<EmployeeEnrollmentLifeEventReport | undefined>;
  issueDeadlineNotice(context: ExecutionContext, input: IssueEmployeeEnrollmentDeadlineNoticeInput): Promise<boolean>;
  findOwnDeadlineNotice(context: ExecutionContext, enrollmentId: string): Promise<{
    contactPath: string; instructions: string; issuedAt: Date;
  } | undefined>;
  findOwn(context: ExecutionContext, enrollmentId: string): Promise<EmployeeEnrollment | undefined>;
}

