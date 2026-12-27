import { err, ok, type ExecutionContext, type Result } from '@wyatt/kernel';
import { UUID, readText, readConcernId } from './employee-manager-concern-validation.ts';
import type { EmployeeManagerConcernRepository, EmployeeRetaliationReport } from './employee-manager-concern-contracts.ts';

export async function reportPossibleRetaliation(
  context: ExecutionContext,
  input: unknown,
  repository: EmployeeManagerConcernRepository,
): Promise<Result<string>> {
  if (context.principal.kind !== 'user') return err({ code: 'forbidden' });
  const concernId = readConcernId(input);
  const description = input && typeof input === 'object' && 'description' in input ? readText(input.description, 4000) : undefined;
  if (!concernId || !description) return err({ code: 'invalid_input' });
  const id = await repository.reportPossibleRetaliation(context, { concernId, description });
  return id ? ok(id) : err({ code: 'not_found' });
}

export async function listRetaliationReportsForAssessment(
  context: ExecutionContext,
  input: unknown,
  repository: EmployeeManagerConcernRepository,
): Promise<Result<readonly EmployeeRetaliationReport[]>> {
  if (context.principal.kind !== 'user' || !context.principal.permissions.includes('workforce.employee_manager_concern.triage')) {
    return err({ code: 'forbidden' });
  }
  const concernId = readConcernId(input);
  if (!concernId) return err({ code: 'invalid_input' });
  const reports = await repository.findRetaliationReports(context, concernId);
  return reports ? ok(reports.map(report => ({ ...report, assessmentStatus: 'awaiting_assessment' as const })))
    : err({ code: 'not_found' });
}

