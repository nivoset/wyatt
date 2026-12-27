import type { ExecutionContext } from '@wyatt/kernel';
import type { ProjectsScenario } from '../../support/projects-scenario';

export const projectTaskOwnerRole = 'support specialist';
export const projectTaskStartDate = '2026-03-02';
export const projectTaskEndDate = '2026-03-03';
export const projectPlanApprovalAction = 'projects.plan.approve';
export const projectPlanDecidedAt = new Date('2026-01-21T00:00:00Z');
export const projectAssetName = 'Portable network tester';
export const projectAssetIntendedUse = 'Verify the support desk network';
export const projectAssetReviewDate = '2026-01-29';
export const unavailableAssetApprovedAt = new Date('2026-01-21T00:00:00Z');
export const projectPlanScope = {
  outcome: 'Open the new customer support desk',
  deliverables: ['Prepared training materials', 'Operational support desk'],
  milestones: [{ name: 'Pilot begins', targetDate: '2026-02-10' }],
  resourceNeeds: ['Two support specialists'],
  assumptions: ['Workspace access is already available'],
};

export const projectTaskAssignments = new WeakMap<ProjectsScenario, Awaited<ReturnType<ProjectsScenario['prepareAccounts']>> & {
  planId: string; unrelatedPlanId: string; taskId: string;
  memberPrincipalId: ExecutionContext['principal']['id']; ownerRole: string; startDate: string; endDate: string;
}>();
export function projectTaskAssignmentFor(scenario: ProjectsScenario) {
  const state = projectTaskAssignments.get(scenario);
  if (!state) throw new Error('Expected an approved project plan and task assignment');
  return state;
}

export const projectResourceConflicts = new WeakMap<ProjectsScenario, {
  projects: Awaited<ReturnType<ProjectsScenario['prepareAccounts']>>['projects'];
  lead: Awaited<ReturnType<ProjectsScenario['prepareAccounts']>>['lead'];
  memberPrincipalId: ExecutionContext['principal']['id']; firstTaskId: string; secondTaskId: string;
}>();
export const projectResourceConflictResults = new WeakMap<ProjectsScenario, unknown>();

export type ProjectTaskReforecastState = Awaited<ReturnType<ProjectsScenario['prepareAccounts']>> & {
  planId: string; taskId: string; approvalTime: Date; ownerRole: string; taskOwner: ExecutionContext;
  originalEndDate: string; forecastCompletionDate: string; linkedMilestoneDate: string;
  unrelatedMilestoneDate: string; unlinkedTaskId: string;
};
export const projectTaskReforecast = new WeakMap<ProjectsScenario, ProjectTaskReforecastState>();
export function projectTaskReforecastFor(scenario: ProjectsScenario) {
  const state = projectTaskReforecast.get(scenario);
  if (!state) throw new Error('Expected an approved plan with a delayed project task');
  return state;
}

export type ProjectExternalCapacityState = Awaited<ReturnType<ProjectsScenario['prepareAccounts']>> & {
  projectLead: ExecutionContext; planId: string; taskId: string; item: string; purpose: string;
  requestedDeliveryDate: string; workSite?: string; request?: unknown;
};
export const projectExternalCapacity = new WeakMap<ProjectsScenario, ProjectExternalCapacityState>();
export function projectExternalCapacityFor(scenario: ProjectsScenario) {
  const state = projectExternalCapacity.get(scenario);
  if (!state) throw new Error('Expected a project task requiring external specialist capacity');
  return state;
}
