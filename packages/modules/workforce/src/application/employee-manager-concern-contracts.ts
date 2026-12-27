import type { ExecutionContext } from '@wyatt/kernel';

export type DesignateEmployeeConcernContactInput = {
  readonly contactPrincipalId: string;
  readonly contactName: string;
};

export type SubmitEmployeeManagerConcernInput = {
  readonly contactPrincipalId: string;
  readonly concernText: string;
};

export type DiscloseEmployeeConcernConflictInput = {
  readonly concernId: string;
  readonly kind: 'personal' | 'reporting_line';
};

export type ReassignEmployeeConcernInput = {
  readonly concernId: string;
  readonly contactPrincipalId: string;
};

export type EmployeeConcernConflictReferral = DiscloseEmployeeConcernConflictInput & {
  readonly disclosedAt: Date;
  readonly handlerPrincipalId: string;
};

export type EmployeeConcernConfidentialityNotice = {
  readonly message: string;
  readonly sentAt: Date;
};

export type RouteEmployeeManagerConcernInput = SubmitEmployeeManagerConcernInput & {
  readonly employeePrincipalId: string;
  readonly implicatedManagerId: string;
};

export type RecordEmployeeConcernAssessmentInput = {
  readonly concernId: string;
  readonly informationGathered: string;
  readonly remainingGaps: string;
  readonly employeeInformationRequest?: string;
};

export type EmployeeConcernAssessment = {
  readonly status: 'under_assessment';
  readonly informationGathered: string;
  readonly remainingGaps: string;
};

export type PublishEmployeeConcernInvestigationUpdateInput = {
  readonly concernId: string;
  readonly expectedUpdateAt: Date;
} & (
  | { readonly kind: 'schedule' }
  | { readonly kind: 'delay'; readonly previousExpectedUpdateAt: Date; readonly reason: string }
);

export type EmployeeConcernInvestigationUpdate = {
  readonly status: 'unresolved';
  readonly expectedUpdateAt: Date;
  readonly delayReason?: string;
};

export type PreserveEmployeeConcernForChargeInput = {
  readonly concernId: string;
  readonly chargeReference: string;
  readonly relevance: string;
  readonly lawsuitReference?: string;
};

export type RecordEmployeeConcernChargeDispositionInput = {
  readonly concernId: string;
  readonly chargeReference: string;
  readonly proceeding: 'charge' | 'lawsuit';
  readonly dispositionReference: string;
};

export type EmployeeManagerConcernReceipt = {
  readonly concernId: string;
  readonly contactName: string;
  readonly contactPrincipalId: string;
  readonly receivedAt: Date;
  readonly intakeStatus: 'received';
  readonly acknowledgedAt?: Date;
  readonly investigationUpdate?: EmployeeConcernInvestigationUpdate;
  readonly employeeInformationRequest?: string;
};

export type AddEmployeeManagerConcernEvidenceInput = {
  readonly concernId: string;
  readonly message: string;
};

export type EmployeeManagerConcernEvidenceReceipt = {
  readonly concernId: string;
  readonly evidenceId: string;
  readonly receivedAt: Date;
};

export type ReportPossibleRetaliationInput = {
  readonly concernId: string;
  readonly description: string;
};

export type EmployeeRetaliationReport = {
  readonly reportId: string;
  readonly concernId: string;
  readonly description: string;
  readonly receivedAt: Date;
  readonly assessmentStatus: 'awaiting_assessment';
};

export type EmployeeManagerConcernEvidence = { readonly evidenceId: string; readonly message: string };

export type EmployeeManagerConcernForTriage = EmployeeManagerConcernReceipt & {
  readonly concernText: string;
  readonly evidence: readonly EmployeeManagerConcernEvidence[];
  readonly assessment?: EmployeeConcernAssessment;
};

type RecordedReceipt = Omit<EmployeeManagerConcernReceipt, 'intakeStatus'>;

export interface EmployeeManagerConcernRepository {
  designate(context: ExecutionContext, input: DesignateEmployeeConcernContactInput): Promise<boolean>;
  submit(context: ExecutionContext, input: SubmitEmployeeManagerConcernInput & { employeeProfileId: string; managerId: string }): Promise<string | undefined>;
  reportPossibleRetaliation(context: ExecutionContext, input: ReportPossibleRetaliationInput): Promise<string | undefined>;
  findRetaliationReports(context: ExecutionContext, concernId: string): Promise<readonly Omit<EmployeeRetaliationReport, 'assessmentStatus'>[] | undefined>;
  discloseConflict(context: ExecutionContext, input: DiscloseEmployeeConcernConflictInput): Promise<boolean>;
  listConflictReferrals(context: ExecutionContext): Promise<readonly EmployeeConcernConflictReferral[]>;
  reassign(context: ExecutionContext, input: ReassignEmployeeConcernInput): Promise<boolean>;
  preserveForCharge(context: ExecutionContext, input: PreserveEmployeeConcernForChargeInput): Promise<boolean>;
  recordChargeDisposition(context: ExecutionContext, input: RecordEmployeeConcernChargeDispositionInput): Promise<boolean>;
  publishInvestigationUpdate(context: ExecutionContext, input: PublishEmployeeConcernInvestigationUpdateInput): Promise<boolean>;
  recordAssessment(context: ExecutionContext, input: RecordEmployeeConcernAssessmentInput): Promise<boolean>;
  acknowledge(context: ExecutionContext, concernId: string): Promise<boolean>;
  sendConfidentialityNotice(context: ExecutionContext, concernId: string, message: string): Promise<boolean>;
  findOwnConfidentialityNotice(context: ExecutionContext, concernId: string): Promise<EmployeeConcernConfidentialityNotice | undefined>;
  route(context: ExecutionContext, input: RouteEmployeeManagerConcernInput): Promise<string | undefined>;
  addEvidence(context: ExecutionContext, input: AddEmployeeManagerConcernEvidenceInput): Promise<EmployeeManagerConcernEvidenceReceipt | undefined>;
  findOwn(context: ExecutionContext, concernId: string): Promise<RecordedReceipt | undefined>;
  findEvidenceForTriage(context: ExecutionContext, concernId: string, evidenceId: string): Promise<EmployeeManagerConcernEvidence | undefined>;
  findForTriage(context: ExecutionContext, concernId: string): Promise<Omit<EmployeeManagerConcernForTriage, 'intakeStatus'> | undefined>;
}

