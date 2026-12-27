import { randomUUID } from 'node:crypto';
import { expect } from '@playwright/test';
import type { ExecutionContext } from '@wyatt/kernel';
import type { ProjectsScenario } from '../../support/projects-scenario';
import { Given, When, Then } from '../../support/fixtures';

const incompleteAcceptance = new WeakMap<ProjectsScenario, {
  projects: Awaited<ReturnType<ProjectsScenario['prepareAccounts']>>['projects'];
  planId: string;
  customer: ExecutionContext;
  lead: ExecutionContext;
  decisionTime: Date;
}>();
const unmetCriterion = 'The delivered guide does not include the required escalation contacts';
const onboardingUnmetCriterion = 'The onboarding checklist does not include the required escalation contacts';

function incompleteAcceptanceFor(scenario: ProjectsScenario) {
  const state = incompleteAcceptance.get(scenario);
  if (!state) throw new Error('Expected a delivered project result with an unmet criterion');
  return state;
}

When('the project lead records the revised forecast', async ({ projectsScenario }) => {
  const state = projectTaskReforecastFor(projectsScenario);
  expect(await state.projects.acknowledgeProjectTaskForecast(
    { ...state.lead, now: new Date('2026-02-20T09:15:00Z') }, {
      taskId: state.taskId, forecastCompletionDate: state.forecastCompletionDate,
    },
  )).toMatchObject({ ok: false, error: { code: 'conflict' } });
  expect(await state.projects.acknowledgeProjectTaskForecast(
    { ...state.lead, now: new Date('2026-02-20T09:45:00Z') }, {
      taskId: state.taskId, forecastCompletionDate: state.forecastCompletionDate,
    },
  )).toMatchObject({ ok: true });
  const otherPlanSubmitter = {
    ...state.lead,
    principal: { ...state.lead.principal, id: state.approver.principal.id },
  };
  expect(await state.projects.acknowledgeProjectTaskForecast(
    { ...otherPlanSubmitter, now: new Date('2026-02-20T09:46:00Z') },
    { taskId: state.taskId, forecastCompletionDate: state.forecastCompletionDate },
  )).toMatchObject({ ok: false, error: { code: 'forbidden' } });
  expect(await state.projects.getProjectTaskForecastReview(
    { ...otherPlanSubmitter, now: new Date('2026-02-20T09:46:00Z') },
    { taskId: state.taskId },
  )).toMatchObject({ ok: false, error: { code: 'forbidden' } });
  const reportAfterNow = '2026-03-17';
  expect(await state.projects.reportProjectTaskDelay(
    { ...state.taskOwner, now: new Date('2026-03-18T00:00:00Z') },
    { taskId: state.taskId, forecastCompletionDate: reportAfterNow },
  )).toMatchObject({ ok: false, error: { code: 'invalid_input' } });
  expect(await state.projects.getProjectTaskForecastReview(
    { ...state.lead, now: new Date('2026-03-18T00:05:00Z') }, { taskId: state.taskId },
  )).toMatchObject({ ok: true, value: { forecastCompletionDate: state.forecastCompletionDate } });
  expect(await state.projects.acknowledgeProjectTaskForecast(
    { ...state.lead, now: new Date('2026-02-20T09:40:00Z') }, {
      taskId: state.taskId, forecastCompletionDate: state.forecastCompletionDate,
    },
  )).toMatchObject({ ok: false, error: { code: 'conflict' } });
  expect(await state.projects.acknowledgeProjectTaskForecast(
    { ...state.lead, now: new Date('2026-02-20T09:45:00Z') }, {
      taskId: state.unlinkedTaskId, forecastCompletionDate: state.forecastCompletionDate,
    },
  )).toMatchObject({ ok: true });
});


Then('affected milestones are marked for review', async ({ projectsScenario }) => {
  const state = projectTaskReforecastFor(projectsScenario);
  expect(await state.projects.getProjectTaskForecastReview(
    { ...state.lead, now: new Date('2026-02-20T08:00:00Z') }, { taskId: state.taskId },
  )).toMatchObject({ ok: false, error: { code: 'not_found' } });
  expect(await state.projects.getProjectTaskForecastReview(
    { ...state.lead, now: new Date('2026-02-20T09:35:00Z') }, { taskId: state.taskId },
  )).toMatchObject({ ok: false, error: { code: 'conflict' } });
  expect(await state.projects.getProjectTaskForecastReview(
    { ...state.lead, now: new Date('2026-02-20T09:50:00Z') }, { taskId: state.taskId },
  )).toMatchObject({
      ok: true,
      value: {
        forecastCompletionDate: state.forecastCompletionDate,
        milestones: [{ name: 'Guide delivered', targetDate: state.linkedMilestoneDate, needsReview: true }],
      },
    });
  expect(await state.projects.getProjectTask(
    { ...state.lead, now: new Date('2026-02-20T09:50:00Z') }, { taskId: state.unlinkedTaskId },
  )).toMatchObject({ ok: true, value: { milestoneIndex: null } });
  expect(await state.projects.getProjectTaskForecastReview(
    { ...state.lead, now: new Date('2026-02-20T09:50:00Z') }, { taskId: state.unlinkedTaskId },
  )).toMatchObject({ ok: true, value: { milestones: [] } });
});


Then('capacity needs are marked for review', async ({ projectsScenario }) => {
  const state = projectTaskReforecastFor(projectsScenario);
  expect(await state.projects.getProjectTaskForecastReview(
    { ...state.lead, now: new Date('2026-02-20T09:50:00Z') }, { taskId: state.taskId },
  ))
    .toMatchObject({
      ok: true,
      value: { capacityNeeds: [{ ownerRole: state.ownerRole, needsReview: true }] },
    });
});


Then('the original plan remains distinguishable from the forecast', async ({ projectsScenario }) => {
  const state = projectTaskReforecastFor(projectsScenario);
  expect(await state.projects.getProjectTask(state.lead, { taskId: state.taskId }))
    .toMatchObject({ ok: true, value: { endDate: state.originalEndDate } });
  expect(await state.projects.getProjectPlanForReview(
    { ...state.approver, now: state.approvalTime }, { planId: state.planId },
  ))
    .toMatchObject({
      ok: true,
      value: {
        status: 'approved',
        milestones: [
          { name: 'Guide delivered', targetDate: state.linkedMilestoneDate },
          { name: 'Unrelated training completed', targetDate: state.unrelatedMilestoneDate },
        ],
      },
    });

  expect(await state.projects.reportProjectTaskDelay(
    { ...state.taskOwner, now: new Date('2026-02-20T09:40:00Z') },
    { taskId: state.taskId, forecastCompletionDate: '2026-03-18' },
  )).toMatchObject({ ok: false, error: { code: 'conflict' } });
  expect(await state.projects.getProjectTaskForecastReview(
    { ...state.lead, now: new Date('2026-02-20T09:50:00Z') }, { taskId: state.taskId },
  )).toMatchObject({ ok: true, value: { forecastCompletionDate: state.forecastCompletionDate } });
  expect(await state.projects.reportProjectTaskDelay(
    { ...state.taskOwner, now: new Date('2026-02-20T10:00:00Z') },
    { taskId: state.taskId, forecastCompletionDate: state.forecastCompletionDate },
  )).toMatchObject({ ok: true });
  expect(await state.projects.getProjectTaskForecastReview(
    { ...state.lead, now: new Date('2026-02-20T09:55:00Z') }, { taskId: state.taskId },
  )).toMatchObject({ ok: true, value: { forecastCompletionDate: state.forecastCompletionDate } });
  expect(await state.projects.acknowledgeProjectTaskForecast(
    { ...state.lead, now: new Date('2026-02-20T10:05:00Z') }, {
      taskId: state.taskId, forecastCompletionDate: state.forecastCompletionDate,
    },
  )).toMatchObject({ ok: true });
  expect(await state.projects.getProjectTaskForecastReview(
    { ...state.lead, now: new Date('2026-02-20T09:55:00Z') }, { taskId: state.taskId },
  )).toMatchObject({ ok: true, value: { forecastCompletionDate: state.forecastCompletionDate } });
  const revisedForecastCompletionDate = '2026-03-20';
  const laterReportTime = new Date('2026-02-20T10:30:00Z');
  expect(await state.projects.reportProjectTaskDelay({ ...state.taskOwner, now: laterReportTime }, {
    taskId: state.taskId, forecastCompletionDate: revisedForecastCompletionDate,
  })).toMatchObject({ ok: true });
  expect(await state.projects.getProjectTaskForecastReview(
    { ...state.lead, now: new Date('2026-02-20T09:55:00Z') }, { taskId: state.taskId },
  )).toMatchObject({ ok: true, value: { forecastCompletionDate: state.forecastCompletionDate } });
  expect(await state.projects.getProjectTaskForecastReview(
    { ...state.lead, now: new Date('2026-02-20T10:35:00Z') }, { taskId: state.taskId },
  )).toMatchObject({ ok: false, error: { code: 'conflict' } });
  expect(await state.projects.acknowledgeProjectTaskForecast(
    { ...state.lead, now: new Date('2026-02-20T10:40:00Z') }, {
      taskId: state.taskId, forecastCompletionDate: state.forecastCompletionDate,
    },
  )).toMatchObject({ ok: false, error: { code: 'conflict' } });
  expect(await state.projects.acknowledgeProjectTaskForecast(
    { ...state.lead, now: new Date('2026-02-20T10:45:00Z') }, {
      taskId: state.taskId, forecastCompletionDate: revisedForecastCompletionDate,
    },
  )).toMatchObject({ ok: true });
  expect(await state.projects.getProjectTaskForecastReview(
    { ...state.lead, now: new Date('2026-02-20T10:50:00Z') }, { taskId: state.taskId },
  )).toMatchObject({ ok: true, value: { forecastCompletionDate: revisedForecastCompletionDate } });
  expect(await state.projects.reportProjectTaskDelay(
    { ...state.taskOwner, now: new Date('2026-02-20T09:50:00Z') },
    { taskId: state.taskId, forecastCompletionDate: state.forecastCompletionDate },
  )).toMatchObject({ ok: false, error: { code: 'conflict' } });
  expect(await state.projects.getProjectTaskForecastReview(
    { ...state.lead, now: new Date('2026-02-20T10:50:00Z') }, { taskId: state.taskId },
  )).toMatchObject({ ok: true, value: { forecastCompletionDate: revisedForecastCompletionDate } });
});


type ProjectExternalCapacityState = Awaited<ReturnType<ProjectsScenario['prepareAccounts']>> & {
  projectLead: ExecutionContext;
  planId: string;
  taskId: string;
  item: string;
  purpose: string;
  requestedDeliveryDate: string;
  workSite?: string;
  request?: unknown;
};

const projectExternalCapacity = new WeakMap<ProjectsScenario, ProjectExternalCapacityState>();

function projectExternalCapacityFor(scenario: ProjectsScenario) {
  const state = projectExternalCapacity.get(scenario);
  if (!state) throw new Error('Expected a project task requiring external specialist capacity');
  return state;
}
