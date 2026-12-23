import { strict as assert } from 'node:assert';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import type { ExecutionContext } from '@wyatt/kernel';
import {
  CONTRACTOR_REMINDER_PREPARE_PERMISSION,
  prepareContractorReminder,
  type ContractorReminderPreviewRepository,
} from '../src/index.js';

const organizationId = randomUUID() as ExecutionContext['organizationId'];
const contractorPrincipalId = `contractor-${randomUUID()}` as ExecutionContext['principal']['id'];
const withPermission: ExecutionContext = {
  organizationId,
  principal: {
    id: `admin-${randomUUID()}` as ExecutionContext['principal']['id'],
    kind: 'user',
    permissions: [CONTRACTOR_REMINDER_PREPARE_PERMISSION],
  },
  now: new Date('2026-04-15T00:00:00.000Z'),
};

test('prepares a generic reminder preview from only the identified contractor’s current workspace checklist', async () => {
  const reads: string[] = [];
  let queued = 0;
  const candidate = {
    contractorPrincipalId,
    contractorName: 'Riley Chen',
    destinationEmail: 'riley@example.test',
    outstandingTaskNames: ['Site safety', 'Tax form'],
  } as const;
  const repository: ContractorReminderPreviewRepository = {
    listCandidates: async () => [candidate],
    findCandidate: async (context, targetPrincipalId) => {
      reads.push(`${context.organizationId}:${targetPrincipalId}`);
      return { ...candidate, contractorPrincipalId: targetPrincipalId };
    },
  };

  const result = await prepareContractorReminder(withPermission, { contractorPrincipalId }, repository);

  assert.equal(result.ok, true);
  if (result.ok) {
    assert.deepEqual(result.value, {
      contractorPrincipalId,
      contractorName: 'Riley Chen',
      destinationEmail: 'riley@example.test',
      outstandingTaskNames: ['Site safety', 'Tax form'],
      message: 'You have outstanding onboarding tasks in Wyatt. Sign in to review your checklist and complete the remaining items.',
    });
  }
  assert.deepEqual(reads, [`${organizationId}:${contractorPrincipalId}`]);
  assert.equal(queued, 0, 'preparing a preview must not queue or send an email');
});

test('denies principals without the dedicated permission before reading contractor data', async () => {
  let reads = 0;
  const repository: ContractorReminderPreviewRepository = {
    listCandidates: async () => [],
    findCandidate: async () => {
      reads += 1;
      return undefined;
    },
  };

  const result = await prepareContractorReminder({
    ...withPermission,
    principal: { ...withPermission.principal, permissions: [] },
  }, { contractorPrincipalId }, repository);

  assert.deepEqual(result, { ok: false, error: { code: 'forbidden' } });
  assert.equal(reads, 0);
});
