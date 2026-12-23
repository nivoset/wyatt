import { strict as assert } from 'node:assert';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import type { ExecutionContext } from '@wyatt/kernel';
import {
  CONTRACTOR_REMINDER_SEND_PERMISSION,
  confirmContractorReminder,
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
    permissions: [CONTRACTOR_REMINDER_SEND_PERMISSION],
  },
  now: new Date('2026-04-15T00:00:00.000Z'),
};

test('prepares a generic reminder preview from only the identified contractor’s current workspace checklist', async () => {
  const reads: string[] = [];
  const candidate = {
    contractorPrincipalId,
    onboardingId: randomUUID(),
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
    claimConfirmation: async () => 'created',
  };

  const result = await prepareContractorReminder(withPermission, { contractorPrincipalId }, repository);

  assert.equal(result.ok, true);
  if (result.ok) {
    assert.deepEqual(result.value, {
      contractorPrincipalId,
      onboardingId: candidate.onboardingId,
      contractorName: 'Riley Chen',
      destinationEmail: 'riley@example.test',
      outstandingTaskNames: ['Site safety', 'Tax form'],
      message: 'You have outstanding onboarding tasks in Wyatt. Sign in to review your checklist and complete the remaining items.',
      confirmationId: result.value.confirmationId,
    });
    assert.match(result.value.confirmationId, /^[0-9a-f-]{36}$/i);
  }
  assert.deepEqual(reads, [`${organizationId}:${contractorPrincipalId}`]);
});

test('denies principals without the dedicated permission before reading contractor data', async () => {
  let reads = 0;
  const repository: ContractorReminderPreviewRepository = {
    listCandidates: async () => [],
    findCandidate: async () => {
      reads += 1;
      return undefined;
    },
    claimConfirmation: async () => 'created',
  };

  const result = await prepareContractorReminder({
    ...withPermission,
    principal: { ...withPermission.principal, permissions: [] },
  }, { contractorPrincipalId }, repository);

  assert.deepEqual(result, { ok: false, error: { code: 'forbidden' } });
  assert.equal(reads, 0);
});

test('confirmation rechecks the current assignment and queues only generic reminder content', async () => {
  const candidate = {
    contractorPrincipalId,
    contractorName: 'Riley Chen',
    destinationEmail: 'riley@example.test',
    outstandingTaskNames: ['Site safety', 'Tax form'],
    onboardingId: randomUUID(),
  };
  const events: unknown[] = [];
  let reads = 0;
  const repository: ContractorReminderPreviewRepository = {
    listCandidates: async () => [candidate],
    findCandidate: async (_context, target) => {
      reads += 1;
      return target === contractorPrincipalId ? candidate : undefined;
    },
    claimConfirmation: async () => 'created',
  };
  const result = await confirmContractorReminder(withPermission, {
    contractorPrincipalId,
    confirmationId: randomUUID(),
  }, repository, async (event) => { events.push(event); });

  assert.equal(result.ok, true);
  assert.equal(reads, 1, 'confirmation must read the current assignment');
  assert.equal(events.length, 1);
  assert.equal((events[0] as { type: string }).type, 'onboarding.contractor-reminder-confirmed.v1');
  assert.equal((events[0] as { aggregateId: string }).aggregateId, candidate.onboardingId);
  assert.deepEqual((events[0] as { payload: unknown }).payload, {
    destinationEmail: 'riley@example.test',
    message: 'You have outstanding onboarding tasks in Wyatt. Sign in to review your checklist and complete the remaining items.',
  });
  assert.equal(JSON.stringify(events[0]).includes('Site safety'), false);
  assert.equal(JSON.stringify(events[0]).includes('Tax form'), false);
});

test('confirmation refuses a stale checklist and a caller without the dedicated permission', async () => {
  const events: unknown[] = [];
  let reads = 0;
  const repository: ContractorReminderPreviewRepository = {
    listCandidates: async () => [],
    findCandidate: async () => { reads += 1; return undefined; },
    claimConfirmation: async () => 'created',
  };
  const input = { contractorPrincipalId, confirmationId: randomUUID() };
  const stale = await confirmContractorReminder(withPermission, input, repository, async (event) => { events.push(event); });
  const denied = await confirmContractorReminder({
    ...withPermission,
    principal: { ...withPermission.principal, permissions: [] },
  }, input, repository, async (event) => { events.push(event); });

  assert.deepEqual(stale, { ok: false, error: { code: 'not_found' } });
  assert.deepEqual(denied, { ok: false, error: { code: 'forbidden' } });
  assert.equal(reads, 1, 'denied confirmation must not re-read recipient or task details');
  assert.equal(events.length, 0);
});

test('confirmation is idempotent for one authorized target while rechecking the current assignment', async () => {
  const candidate = {
    contractorPrincipalId,
    onboardingId: randomUUID(),
    contractorName: 'Riley Chen',
    destinationEmail: 'riley@example.test',
    outstandingTaskNames: ['Site safety'],
  };
  const claimed = new Set<string>();
  const events: unknown[] = [];
  let reads = 0;
  const repository: ContractorReminderPreviewRepository = {
    listCandidates: async () => [candidate],
    findCandidate: async () => { reads += 1; return candidate; },
    claimConfirmation: async (_context, confirmationId, target) => {
      if (target !== contractorPrincipalId) return undefined;
      if (claimed.has(confirmationId)) return 'duplicate';
      claimed.add(confirmationId);
      return 'created';
    },
  };
  const input = { contractorPrincipalId, confirmationId: randomUUID() };
  const first = await confirmContractorReminder(withPermission, input, repository, async (event) => { events.push(event); });
  const retry = await confirmContractorReminder(withPermission, input, repository, async (event) => { events.push(event); });

  assert.deepEqual(first, { ok: true, value: { queued: true, duplicate: false } });
  assert.deepEqual(retry, { ok: true, value: { queued: true, duplicate: true } });
  assert.equal(reads, 2);
  assert.equal(events.length, 1);
});
