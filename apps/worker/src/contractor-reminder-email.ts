import nodemailer from 'nodemailer';
import type { ClaimedWork, DatabaseTransaction, OrganizationClient } from '@wyatt/db';
import type { ExecutionContext } from '@wyatt/kernel';
import { CONTRACTOR_REMINDER_MESSAGE } from '@wyatt/onboarding';

const eventType = 'onboarding.contractor-reminder-confirmed.v1';
type ReminderPayload = { readonly destinationEmail: string; readonly message: string };
type MailSender = (input: { readonly from: string; readonly to: string; readonly subject: string; readonly text: string }) => Promise<void>;
type EmailTransport = ReturnType<typeof nodemailer.createTransport>;
let transport: EmailTransport | undefined;
let transportURL: string | undefined;

export async function sendContractorReminderEmail(
  work: ClaimedWork,
  _context: ExecutionContext,
  _transaction: DatabaseTransaction,
  client: OrganizationClient,
  send: MailSender = smtpSender,
): Promise<void> {
  if (work.kind !== 'outbox' || work.name !== eventType) throw new Error('Unexpected work for contractor reminder email handler');
  const payload = parsePayload(work.payload);
  await send({
    from: requiredEnvironment('WYATT_EMAIL_FROM'),
    to: payload.destinationEmail,
    subject: 'A reminder to review your onboarding tasks',
    text: payload.message,
  });
  const scrubbed = await client.query(
    "UPDATE platform.outbox SET payload = payload - 'destinationEmail' WHERE organization_id = $1 AND id = $2",
    [work.organizationId, work.id],
  );
  if (scrubbed.rowCount !== 1) throw new Error('Delivered contractor reminder event could not be scrubbed');
}

function parsePayload(value: unknown): ReminderPayload {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Contractor reminder event payload must be an object');
  const payload = value as Record<string, unknown>;
  if (typeof payload.destinationEmail !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.destinationEmail)
    || payload.message !== CONTRACTOR_REMINDER_MESSAGE || Object.keys(payload).some((key) => !['destinationEmail', 'message'].includes(key))) {
    throw new Error('Contractor reminder event payload is invalid');
  }
  return { destinationEmail: payload.destinationEmail, message: payload.message };
}

async function smtpSender(message: Parameters<MailSender>[0]): Promise<void> {
  const smtpURL = requiredEnvironment('WYATT_EMAIL_SMTP_URL');
  await getTransport(smtpURL).sendMail(message);
}

function getTransport(smtpURL: string): EmailTransport {
  if (transport && transportURL === smtpURL) return transport;
  const parsed = new URL(smtpURL);
  if (parsed.protocol !== 'smtp:' && parsed.protocol !== 'smtps:') {
    throw new TypeError('WYATT_EMAIL_SMTP_URL must use smtp:// or smtps://');
  }
  transport = nodemailer.createTransport(smtpURL);
  transportURL = smtpURL;
  return transport;
}

function requiredEnvironment(name: string): string {
  const value = process.env[name];
  if (!value?.trim()) throw new Error(`${name} is required for contractor reminder email delivery`);
  return value;
}
