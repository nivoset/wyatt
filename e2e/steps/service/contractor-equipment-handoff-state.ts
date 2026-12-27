import { randomUUID } from 'node:crypto';
import type { ExecutionContext } from '@wyatt/kernel';
import type { WorkplaceDeviceInventory } from '@wyatt/access';
import type { WorkforceScenario } from '../../support/workforce-scenario';

export const assetReference = 'LT-001';
export const states = new WeakMap<object, {
  access: Awaited<ReturnType<WorkforceScenario['prepareContractorEngagementAccess']>>['access'];
  contractor: ExecutionContext;
  administrator: ExecutionContext;
  opsOwner?: ExecutionContext;
  fulfiller?: ExecutionContext;
  handoffReference?: string;
  serialNumber?: string;
  handedOffAt?: Date;
  acknowledgedAt?: Date;
  contractorReadback?: WorkplaceDeviceInventory;
  disputeReportedAt?: Date;
}>();

export type State = NonNullable<ReturnType<typeof states.get>>;

export function stateFor(scenario: object): State {
  const state = states.get(scenario);
  if (!state) throw new Error('Expected the synthetic contractor equipment rehearsal');
  return state;
}

export function permitted(context: ExecutionContext, permission: string): ExecutionContext {
  return {
    ...context,
    principal: {
      ...context.principal,
      id: randomUUID() as ExecutionContext['principal']['id'],
      permissions: [permission],
    },
  };
}
