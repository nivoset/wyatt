import type { ExecutionContext } from '@wyatt/kernel';
import type { WorkforceScenario } from '../../support/workforce-scenario';
import { randomUUID } from 'node:crypto';
import type { TalentScenario } from '../../support/talent-scenario';
import { expect } from '@playwright/test';
import { Given, When, Then } from '../../support/fixtures';

type PerformanceAccounts = Awaited<ReturnType<WorkforceScenario['preparePerformanceHandoffAccounts']>>;
type MissedObjectiveInput = Parameters<PerformanceAccounts['talent']['recordMissedObjectiveDeadline']>[1];
const missedObjectives = new WeakMap<WorkforceScenario, {
  talent: PerformanceAccounts['talent'];
  manager: ExecutionContext;
  input: MissedObjectiveInput;
  deadline: string;
}>();

function missedObjective(scenario: WorkforceScenario) {
  const fixture = missedObjectives.get(scenario);
  if (!fixture) throw new Error('Expected a performance objective with a missed deadline');
  return fixture;
}

Given('a worker has not met an objective deadline', async ({ workforceScenario }) => {
  const { talent, employee } = await workforceScenario.preparePerformanceHandoffAccounts();
  const deadline = employee.now.toISOString().slice(0, 10);
  const objective = await talent.recordOwnPerformanceObjective({
    ...employee, principal: { ...employee.principal, permissions: ['talent.objective.record.own'] },
  }, {
    objective: 'Complete the scheduled handoff review',
    successMeasure: 'Record the agreed handoff improvements',
    reviewDate: deadline,
  });
  if (!objective.ok) throw new Error('Expected a recorded performance objective');
  const manager = {
    ...employee, principal: {
      ...employee.principal,
      id: workforceScenario.employeeProfileDetails.managerId as ExecutionContext['principal']['id'],
      permissions: ['talent.performance.feedback.record', 'talent.performance.handoff.read'],
    },
  };
  const input = {
    workerPrincipalId: employee.principal.id, objectiveId: objective.value.id,
    contextNote: 'The worker was temporarily reassigned to urgent coverage.',
    changedPriorities: 'Finish the coverage handoff before rescheduling the review.',
  };
  expect(await talent.recordMissedObjectiveDeadline(manager, input))
    .toEqual({ ok: false, error: { code: 'conflict' } });
  missedObjectives.set(workforceScenario, {
    talent, input, deadline, manager: { ...manager, now: new Date(manager.now.getTime() + 86_400_000) },
  });
});

When('the manager records the outcome', async ({ workforceScenario }) => {
  const { talent, manager, input, deadline } = missedObjective(workforceScenario);
  expect(await talent.recordMissedObjectiveDeadline({
    ...manager, principal: { ...manager.principal, id: randomUUID() as ExecutionContext['principal']['id'] },
  }, input)).toEqual({ ok: false, error: { code: 'forbidden' } });
  const recorded = await talent.recordMissedObjectiveDeadline(manager, input);
  expect(recorded).toEqual({
    ok: true, value: {
      ...input, deadline, status: 'missed_deadline', recordedBy: manager.principal.id, recordedAt: manager.now,
    },
  });
  expect(await talent.recordMissedObjectiveDeadline(manager, input)).toEqual(recorded);
  expect(await talent.recordMissedObjectiveDeadline(manager, { ...input, changedPriorities: 'Different priorities' }))
    .toEqual({ ok: false, error: { code: 'conflict' } });
});

Then('the record distinguishes the missed deadline from any documented context or changed priorities', async ({ workforceScenario }) => {
  const { talent, manager, input, deadline } = missedObjective(workforceScenario);
  const key = { workerPrincipalId: input.workerPrincipalId, objectiveId: input.objectiveId };
  expect(await talent.getMissedObjectiveDeadline(manager, key)).toEqual({
    ok: true, value: { ...input, deadline, status: 'missed_deadline', recordedBy: manager.principal.id, recordedAt: manager.now },
  });
  expect(await talent.reviewPerformanceHandoff(manager, { workerPrincipalId: input.workerPrincipalId })).toMatchObject({
    ok: true, value: { objectives: [{ id: input.objectiveId, reviewDate: deadline }] },
  });
});
