import { strict as assert } from 'node:assert';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import type { ClaimedWork, DatabaseTransaction, OrganizationClient } from '@wyatt/db';
import type { ExecutionContext } from '@wyatt/kernel';
import { CONTRACTOR_REMINDER_MESSAGE } from '@wyatt/onboarding';
import { sendContractorReminderEmail } from '../src/contractor-reminder-email.js';

test('delivers only the generic contractor reminder and scrubs the recipient after delivery', async () => {
  const organizationId = randomUUID();
  const eventId = randomUUID();
  const messages: unknown[] = [];
  const updates: { query: string; values?: unknown[] }[] = [];
  const work = {
    kind: 'outbox',
    organizationId,
    id: eventId,
    eventId,
    name: 'onboarding.contractor-reminder-confirmed.v1',
    payload: { destinationEmail: 'riley@example.test', message: CONTRACTOR_REMINDER_MESSAGE },
    attempts: 1,
  } as ClaimedWork;
  const client = {
    query: async (query: string, values?: unknown[]) => {
      updates.push({ query, values });
      return { rowCount: 1, rows: [] };
    },
  } as unknown as OrganizationClient;
  const context: ExecutionContext = {
    organizationId: organizationId as ExecutionContext['organizationId'],
    principal: { id: 'worker' as ExecutionContext['principal']['id'], kind: 'client', permissions: [] },
    now: new Date('2026-04-15T00:00:00.000Z'),
  };
  const previousFrom = process.env.WYATT_EMAIL_FROM;
  process.env.WYATT_EMAIL_FROM = 'Wyatt test <wyatt@example.test>';
  try {
    await sendContractorReminderEmail(work, context, {} as DatabaseTransaction, client, async (message) => { messages.push(message); });
  } finally {
    if (previousFrom === undefined) delete process.env.WYATT_EMAIL_FROM;
    else process.env.WYATT_EMAIL_FROM = previousFrom;
  }

  assert.deepEqual(messages, [{
    from: 'Wyatt test <wyatt@example.test>',
    to: 'riley@example.test',
    subject: 'A reminder to review your onboarding tasks',
    text: CONTRACTOR_REMINDER_MESSAGE,
  }]);
  assert.equal(JSON.stringify(messages).includes('Site safety'), false);
  assert.equal(JSON.stringify(messages).includes('Tax form'), false);
  assert.equal(updates.length, 1);
  assert.equal(updates[0]?.query.includes("payload = payload - 'destinationEmail'"), true);
});

test('rejects reminder payloads containing task or case details before delivery', async () => {
  let delivered = false;
  const work = {
    kind: 'outbox', id: randomUUID(), organizationId: randomUUID(), eventId: randomUUID(), attempts: 1,
    name: 'onboarding.contractor-reminder-confirmed.v1',
    payload: { destinationEmail: 'riley@example.test', message: 'Site safety is overdue.' },
  } as ClaimedWork;
  const context: ExecutionContext = {
    organizationId: work.organizationId as ExecutionContext['organizationId'],
    principal: { id: 'worker' as ExecutionContext['principal']['id'], kind: 'client', permissions: [] },
    now: new Date(),
  };
  const client = { query: async () => ({ rowCount: 1, rows: [] }) } as unknown as OrganizationClient;
  const previousFrom = process.env.WYATT_EMAIL_FROM;
  process.env.WYATT_EMAIL_FROM = 'Wyatt test <wyatt@example.test>';
  try {
    await assert.rejects(() => sendContractorReminderEmail(work, context, {} as DatabaseTransaction, client, async () => { delivered = true; }), /payload is invalid/);
  } finally {
    if (previousFrom === undefined) delete process.env.WYATT_EMAIL_FROM;
    else process.env.WYATT_EMAIL_FROM = previousFrom;
  }
  assert.equal(delivered, false);
});

test('rejects duplicate task-detail fields in an outbox event before delivery', async () => {
  let delivered = false;
  const work = {
    kind: 'outbox', id: randomUUID(), organizationId: randomUUID(), eventId: randomUUID(), attempts: 1,
    name: 'onboarding.contractor-reminder-confirmed.v1',
    payload: { destinationEmail: 'riley@example.test', message: CONTRACTOR_REMINDER_MESSAGE, taskNames: ['Site safety'] },
  } as ClaimedWork;
  const context: ExecutionContext = {
    organizationId: work.organizationId as ExecutionContext['organizationId'],
    principal: { id: 'worker' as ExecutionContext['principal']['id'], kind: 'client', permissions: [] },
    now: new Date(),
  };
  const client = { query: async () => ({ rowCount: 1, rows: [] }) } as unknown as OrganizationClient;
  const previousFrom = process.env.WYATT_EMAIL_FROM;
  process.env.WYATT_EMAIL_FROM = 'Wyatt test <wyatt@example.test>';
  try {
    await assert.rejects(() => sendContractorReminderEmail(work, context, {} as DatabaseTransaction, client, async () => { delivered = true; }), /payload is invalid/);
  } finally {
    if (previousFrom === undefined) delete process.env.WYATT_EMAIL_FROM;
    else process.env.WYATT_EMAIL_FROM = previousFrom;
  }
  assert.equal(delivered, false);
});
