import { randomUUID } from 'node:crypto';
import { createDatabase, withOrganization, type Database } from '@wyatt/db';
import type { DashboardAcceptanceScenario } from './dashboard-acceptance';

export class ContractorReminderAcceptanceScenario {
  private database?: Database;
  private organizationId?: string;
  private readonly rileyPrincipalId = `reminder-riley-${randomUUID()}`;
  private readonly peerPrincipalId = `reminder-peer-${randomUUID()}`;
  private readonly taskNames = ['Site safety', 'Tax form'];
  private readonly peerTaskName = 'Other contractor private task';
  private outstandingBefore = 0;
  private queuedBefore = 0;
  private lastConfirmationId?: string;

  async provision(dashboard: DashboardAcceptanceScenario): Promise<void> {
    const owner = dashboard.owner;
    if (!owner || !dashboard.wyatt) throw new Error('Sign in as a workspace administrator before setting up reminder acceptance data');
    const ownerUrl = process.env.DATABASE_OWNER_URL;
    if (!ownerUrl) throw new Error('DATABASE_OWNER_URL is required for reminder acceptance setup');
    this.database = createDatabase(ownerUrl);
    this.organizationId = owner.organizationId;
    const ownerDatabase = this.database;
    await withOrganization(ownerDatabase, owner, async (_transaction, client) => {
      for (const [principalId, name, email] of [
        [this.rileyPrincipalId, 'Riley Chen', 'riley.chen@example.test'],
        [this.peerPrincipalId, 'Morgan Lee', 'morgan.lee@example.test'],
      ] as const) {
        const invitationId = randomUUID();
        await client.query(
          `INSERT INTO onboarding.contractor_invitations
            (organization_id, id, contractor_name, destination_email, token_hash, expires_at,
             status, issued_by_principal_id, issued_at, redeemed_by_principal_id, redeemed_at)
           VALUES ($1, $2, $3, $4, decode(repeat('ab', 32), 'hex'), now() + interval '7 days',
             'redeemed', $5, now(), $6, now())`,
          [owner.organizationId, invitationId, name, email, owner.principal.id, principalId],
        );
        await client.query(
          `INSERT INTO access.contractor_memberships (organization_id, principal_id, invitation_id, granted_at)
           VALUES ($1, $2, $3, now())`,
          [owner.organizationId, principalId, invitationId],
        );
        const onboardingId = randomUUID();
        await client.query(
          `INSERT INTO onboarding.contractor_onboardings
            (organization_id, id, contractor_principal_id, work_state, start_date, status)
           VALUES ($1, $2, $3, 'Ontario', DATE '2027-04-01', 'pending')`,
          [owner.organizationId, onboardingId, principalId],
        );
        const tasks = principalId === this.rileyPrincipalId ? this.taskNames : [this.peerTaskName];
        for (const taskName of tasks) {
          await client.query(
            `INSERT INTO onboarding.contractor_document_reviews
              (organization_id, id, contractor_onboarding_id, engagement_id, task_name,
               document_ids, instructions, assigned_by)
             VALUES ($1, $2, $3, $4, $5, ARRAY[gen_random_uuid()], 'Synthetic test instructions.', $6)`,
            [owner.organizationId, randomUUID(), onboardingId, randomUUID(), taskName, owner.principal.id],
          );
        }
      }
      const outstanding = await client.query<{ count: string }>(
        'SELECT count(*)::text AS count FROM onboarding.contractor_document_reviews WHERE organization_id = $1',
        [owner.organizationId],
      );
      this.outstandingBefore = Number(outstanding.rows[0]?.count ?? '0');
      const queued = await client.query<{ count: string }>(
        "SELECT count(*)::text AS count FROM platform.outbox WHERE organization_id = $1 AND event_type ILIKE '%contractor%reminder%'",
        [owner.organizationId],
      );
      this.queuedBefore = Number(queued.rows[0]?.count ?? '0');
    });
  }

  get rileyName(): string { return 'Riley Chen'; }
  get rileyEmail(): string { return 'riley.chen@example.test'; }
  get rileyTasks(): readonly string[] { return this.taskNames; }
  get peerTask(): string { return this.peerTaskName; }
  get rileyPrincipal(): string { return this.rileyPrincipalId; }
  set confirmationId(value: string) { this.lastConfirmationId = value; }

  async confirmAgain(dashboard: DashboardAcceptanceScenario) {
    const actor = dashboard.actor;
    const wyatt = dashboard.wyatt;
    if (!actor || !wyatt || !this.lastConfirmationId) throw new Error('A confirmed reminder and administrator context are required');
    return wyatt.modules.onboarding.confirmContractorReminder(actor, {
      contractorPrincipalId: this.rileyPrincipalId,
      confirmationId: this.lastConfirmationId,
    });
  }

  async removeRileyAssignments(): Promise<void> {
    if (!this.database || !this.organizationId) throw new Error('Reminder data must be provisioned first');
    await withOrganization(this.database, { organizationId: this.organizationId }, async (_transaction, client) => {
      await client.query(
        'DELETE FROM onboarding.contractor_document_reviews WHERE organization_id = $1 AND contractor_onboarding_id IN (SELECT id FROM onboarding.contractor_onboardings WHERE organization_id = $1 AND contractor_principal_id = $2)',
        [this.organizationId, this.rileyPrincipalId],
      );
    });
  }

  async reminderWasNotQueued(): Promise<boolean> {
    if (!this.database || !this.organizationId) throw new Error('Reminder data must be provisioned first');
    return withOrganization(this.database, { organizationId: this.organizationId }, async (_transaction, client) => {
      const result = await client.query<{ count: string }>(
        "SELECT count(*)::text AS count FROM platform.outbox WHERE organization_id = $1 AND event_type ILIKE '%contractor%reminder%'",
        [this.organizationId],
      );
      return Number(result.rows[0]?.count ?? '0') === this.queuedBefore;
    });
  }

  async queuedReminderPayload(): Promise<{ destinationEmail: string; message: string } | undefined> {
    if (!this.database || !this.organizationId) throw new Error('Reminder data must be provisioned first');
    return withOrganization(this.database, { organizationId: this.organizationId }, async (_transaction, client) => {
      const result = await client.query<{ payload: unknown }>(
        "SELECT payload FROM platform.outbox WHERE organization_id = $1 AND event_type = 'onboarding.contractor-reminder-confirmed.v1'",
        [this.organizationId],
      );
      const payload = result.rows[0]?.payload;
      if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return undefined;
      return payload as { destinationEmail: string; message: string };
    });
  }

  async queuedReminderIsUnique(): Promise<boolean> {
    if (!this.database || !this.organizationId) throw new Error('Reminder data must be provisioned first');
    return withOrganization(this.database, { organizationId: this.organizationId }, async (_transaction, client) => {
      const result = await client.query<{ count: string }>(
        "SELECT count(*)::text AS count FROM platform.outbox WHERE organization_id = $1 AND event_type = 'onboarding.contractor-reminder-confirmed.v1'",
        [this.organizationId],
      );
      return Number(result.rows[0]?.count ?? '0') === 1;
    });
  }

  async progressIsUnchanged(): Promise<boolean> {
    if (!this.database || !this.organizationId) throw new Error('Reminder data must be provisioned first');
    return withOrganization(this.database, { organizationId: this.organizationId }, async (_transaction, client) => {
      const result = await client.query<{ count: string }>(
        'SELECT count(*)::text AS count FROM onboarding.contractor_document_reviews WHERE organization_id = $1',
        [this.organizationId],
      );
      return Number(result.rows[0]?.count ?? '0') === this.outstandingBefore;
    });
  }

  async close(): Promise<void> {
    if (this.database && this.organizationId) {
      await withOrganization(this.database, { organizationId: this.organizationId }, async (_transaction, client) => {
        await client.query("DELETE FROM platform.outbox WHERE organization_id = $1 AND event_type = 'onboarding.contractor-reminder-confirmed.v1'", [this.organizationId]);
        await client.query('DELETE FROM onboarding.contractor_document_reviews WHERE organization_id = $1 AND contractor_onboarding_id IN (SELECT id FROM onboarding.contractor_onboardings WHERE organization_id = $1 AND contractor_principal_id = ANY($2::text[]))', [this.organizationId, [this.rileyPrincipalId, this.peerPrincipalId]]);
        await client.query('DELETE FROM onboarding.contractor_onboardings WHERE organization_id = $1 AND contractor_principal_id = ANY($2::text[])', [this.organizationId, [this.rileyPrincipalId, this.peerPrincipalId]]);
        await client.query('DELETE FROM access.contractor_memberships WHERE organization_id = $1 AND principal_id = ANY($2::text[])', [this.organizationId, [this.rileyPrincipalId, this.peerPrincipalId]]);
        await client.query('DELETE FROM onboarding.contractor_invitations WHERE organization_id = $1 AND redeemed_by_principal_id = ANY($2::text[])', [this.organizationId, [this.rileyPrincipalId, this.peerPrincipalId]]);
      });
    }
    await this.database?.close();
  }
}
