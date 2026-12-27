import type { ExecutionContext } from '@wyatt/kernel';
import type { ProjectsScenario } from '../../support/projects-scenario';

export const projectTaskOwnerRole = 'support specialist';
export const projectTaskStartDate = '2026-03-02';
export const projectTaskEndDate = '2026-03-03';
export const projectPlanApprovalAction = 'projects.plan.approve';
export const projectAssetName = 'Portable network tester';
export const projectAssetIntendedUse = 'Verify the support desk network';
export const projectAssetReviewDate = '2026-01-29';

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
