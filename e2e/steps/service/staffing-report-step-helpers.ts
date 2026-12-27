import type { WorkforceScenario } from '../../support/workforce-scenario';
import type { ExecutionContext } from '@wyatt/kernel';

export type Accounts = Awaited<ReturnType<WorkforceScenario['prepareStaffingReportAccounts']>>;
export const accounts = new WeakMap<WorkforceScenario, Accounts & { analyst: ExecutionContext }>();
export const purpose = 'staffing_inventory' as const;
export const aggregateReports = new WeakMap<WorkforceScenario, string>();
export const aggregatePresentations = new WeakMap<WorkforceScenario, Awaited<ReturnType<Accounts['workforce']['presentAggregateTrend']>>>();
export function aggregateReportId(scenario: WorkforceScenario) {
  const id = aggregateReports.get(scenario);
  if (!id) throw new Error('Expected an aggregate workforce report');
  return id;
}

export function reportAccounts(scenario: WorkforceScenario) {
  const fixture = accounts.get(scenario);
  if (!fixture) throw new Error('Expected staffing report accounts and source records');
  return fixture;
}
