import { randomUUID } from 'node:crypto';
import { sql } from 'drizzle-orm';
import type { ExecutionContext, OrganizationId, Result } from '@wyatt/kernel';
import { withOrganization, type DatabaseTransaction } from '@wyatt/db';
import type { ApprovalGateInput } from '@wyatt/workflow';
import type { ModuleDefinition, PublicOperation, PublicBootstrapOperation, UnitOfWork, Wyatt, WyattAdapters } from './types.ts';

export function createWyatt(adapters: WyattAdapters): Wyatt {
  if (!adapters?.database) throw new Error('createWyatt requires a database adapter');

  const registered: Record<string, Record<string, PublicOperation>> = {};
  const bootstrapRegistered: Record<string, Record<string, PublicBootstrapOperation>> = {};

  for (const [moduleName, module] of Object.entries(adapters.modules ?? {})) {
    const operations: Record<string, PublicOperation> = {};
    for (const [operationName, operation] of Object.entries(module.operations)) {
      operations[operationName] = (context, input) =>
        withOrganization(adapters.database, context, (transaction) =>
          operation(context, input, createUnitOfWork(adapters, transaction, context)),
        );
    }
    registered[moduleName] = operations;

    const bootstrapOperations: Record<string, PublicBootstrapOperation> = {};
    for (const [operationName, operation] of Object.entries(module.bootstrapOperations ?? {})) {
      bootstrapOperations[operationName] = (principal, input) => {
        const context: ExecutionContext = {
          organizationId: randomUUID() as OrganizationId,
          principal,
          now: new Date(),
        };
        return withOrganization(adapters.database, context, (transaction) =>
          operation(context, input, createUnitOfWork(adapters, transaction, context)),
        );
      };
    }
    if (Object.keys(bootstrapOperations).length > 0) bootstrapRegistered[moduleName] = bootstrapOperations;
  }

  return {
    modules: registryProxy(registered, 'module'),
    bootstrap: registryProxy(bootstrapRegistered, 'bootstrap'),
  };
}

async function persistOutboxEvent(transaction: unknown, context: ExecutionContext, event: unknown): Promise<void> {
  if (!isOutboxEvent(event)) throw new TypeError('Domain event must include a valid id, aggregate, type, time, and payload');
  const payload = JSON.stringify(event.payload);
  await (transaction as DatabaseTransaction).execute(sql`
    INSERT INTO platform.outbox (organization_id, id, aggregate_id, event_id, event_type, payload, occurred_at)
    VALUES (
      ${context.organizationId}::uuid,
      ${event.id}::uuid,
      ${event.aggregateId}::uuid,
      ${event.id}::uuid,
      ${event.type},
      ${payload}::jsonb,
      ${event.occurredAt}
    )
  `);
}

function isOutboxEvent(value: unknown): value is {
  readonly id: string;
  readonly aggregateId: string;
  readonly type: string;
  readonly occurredAt: Date;
  readonly payload: unknown;
} {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const event = value as Record<string, unknown>;
  return typeof event.id === 'string'
    && typeof event.aggregateId === 'string'
    && typeof event.type === 'string'
    && event.occurredAt instanceof Date
    && Number.isFinite(event.occurredAt.getTime())
    && typeof event.payload === 'object'
    && event.payload !== null
    && !Array.isArray(event.payload);
}
function createUnitOfWork(adapters: WyattAdapters, transaction: unknown, context: ExecutionContext): UnitOfWork {
  return {
    transaction,
    context,
    ...(adapters.approvalGate
      ? { approvalGate: (input: unknown) => adapters.approvalGate!(transaction, context, input as ApprovalGateInput) }
      : {}),
    outbox: (event: unknown) => (adapters.outbox ?? persistOutboxEvent)(transaction, context, event),
    ...(adapters.workflowApprovalRequest
      ? { workflowApprovalRequest: (input: ApprovalGateInput) => adapters.workflowApprovalRequest!(transaction, context, input) }
      : {}),
  };
}

function registryProxy<T extends Record<string, Record<string, unknown>>>(registry: T, kind: 'module' | 'bootstrap'): T {
  return new Proxy(registry, {
    get(modules, moduleName: string | symbol) {
      if (typeof moduleName !== 'string' || !(moduleName in modules)) {
        throw new Error(`${kind === 'module' ? 'Module' : 'Bootstrap module'} is not registered: ${String(moduleName)}`);
      }
      return new Proxy(modules[moduleName]!, {
        get(operations, operationName: string | symbol) {
          if (typeof operationName !== 'string' || !(operationName in operations)) {
            throw new Error(`${kind === 'module' ? 'Operation' : 'Bootstrap operation'} is not registered: ${moduleName}.${String(operationName)}`);
          }
          return operations[operationName];
        },
      });
    },
  });
}
