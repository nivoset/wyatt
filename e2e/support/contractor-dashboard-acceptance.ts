import { randomUUID } from "node:crypto";
import { createDatabase, withOrganization, type Database } from "@wyatt/db";
import { migrateModule } from "@wyatt/db/migrate";
import type { ExecutionContext, OrganizationId, Principal } from "@wyatt/kernel";
import { accessMigrations } from "@wyatt/access/migrations";
import { onboardingMigrations } from "@wyatt/onboarding/migrations";
import { organizationMigrations } from "@wyatt/organization/migrations";
import { workforceMigrations } from "@wyatt/workforce/migrations";
import { createWyattApplication, type WyattApplication } from "@wyatt/service";
import { workspaceHost } from "@wyatt/organization/contracts";

const documentReviewPermission = "onboarding.contractor.document_review.assign";

/** Persisted tenant setup for DASHBOARD-005; its document values are opaque references only. */
export class ContractorDashboardAcceptanceScenario {
  private ownerDatabase?: Database;
  private appDatabase?: Database;
  private wyatt?: WyattApplication;
  private organizationId?: OrganizationId;
  private dashboardURL?: string;
  private ownAssignments: {
    readonly name: string;
    readonly engagementId: string;
    readonly documentLabel: string;
    readonly documentReferences: readonly string[];
    readonly instructions: string;
  }[] = [];
  private peerReference?: string;
  private peerTask?: { readonly name: string; readonly instructions: string };
  readonly instructions = "Review the assigned engagement documents and contact Harbor Works if a reference is unavailable.";

  async provisionLinkedContractor(
    contractor: { id: string; email: string },
    tasks?: readonly { readonly name: string; readonly documentLabel: string; readonly instructions: string }[],
    peerTaskName = "Review engagement documents",
  ): Promise<void> {
    const ownerUrl = process.env.DATABASE_OWNER_URL;
    const appUrl = process.env.DATABASE_APP_URL;
    const baseDomain = process.env.WYATT_ORGANIZATION_BASE_DOMAIN ?? "localtest.me";
    if (!ownerUrl || !appUrl) throw new Error("DATABASE_OWNER_URL and DATABASE_APP_URL are required for contractor dashboard acceptance setup");

    await migrateModule(ownerUrl, "organization", organizationMigrations);
    await migrateModule(ownerUrl, "workforce", workforceMigrations);
    await migrateModule(ownerUrl, "access", accessMigrations);
    await migrateModule(ownerUrl, "onboarding", onboardingMigrations);
    this.ownerDatabase = createDatabase(ownerUrl);
    this.appDatabase = createDatabase(appUrl);
    this.wyatt = createWyattApplication({
      database: this.appDatabase,
      organizationBaseDomain: baseDomain,
      workspaceProfiles: {
        getForOrganization: async () => ({
          ok: true,
          value: {
            name: "Harbor Works",
            country: "CA",
            contractorSignupApproved: true,
            enabledServiceRequiredInformation: [],
            onboardingTasks: [],
          },
        }),
      },
    });

    const administrator: Principal = {
      id: `contractor-dashboard-admin-${randomUUID()}` as Principal["id"],
      kind: "user",
      permissions: ["organization.create", documentReviewPermission],
    };
    const created = await this.wyatt.bootstrap.organization.createWorkspace(administrator, {
      name: "Harbor Works",
      primaryOperatingJurisdiction: "Ontario, Canada",
    });
    if (!created.ok) throw new Error(`Could not provision Harbor Works (${created.error.code})`);
    this.organizationId = created.value.id;
    const adminContext: ExecutionContext = { organizationId: created.value.id, principal: administrator, now: new Date() };

    const own = await this.provisionContractorOnboarding(contractor.id, contractor.email, adminContext, tasks ?? [
      { name: "Review engagement documents", documentLabel: "Engagement document", instructions: this.instructions },
    ]);
    const peerId = `dashboard-peer-${randomUUID()}`;
    const peer = await this.provisionContractorOnboarding(peerId, `dashboard-peer-${randomUUID()}@wyatt.test`, adminContext, [
      { name: peerTaskName, documentLabel: "Peer-only task guide", instructions: "Do not expose this task to another contractor." },
    ]);
    this.ownAssignments = own.assignments;
    this.peerReference = peer.references[0];
    this.peerTask = peer.assignments[0] ? { name: peer.assignments[0].name, instructions: peer.assignments[0].instructions } : undefined;

    const host = workspaceHost(created.value.id, baseDomain);
    const appOrigin = process.env.WYATT_E2E_AUTH_URL ?? process.env.BETTER_AUTH_URL ?? "http://localhost:3101";
    const url = new URL("/dashboard", appOrigin);
    url.hostname = host;
    this.dashboardURL = url.toString();
  }

  private async provisionContractorOnboarding(
    principalId: string,
    email: string,
    adminContext: ExecutionContext,
    tasks: readonly { readonly name: string; readonly documentLabel: string; readonly instructions: string }[] = [
      { name: "Review engagement documents", documentLabel: "Engagement document", instructions: this.instructions },
    ],
  ) {
    if (!this.wyatt || !this.appDatabase) throw new Error("Provision the Harbor Works workspace first");
    const contractorContext: ExecutionContext = {
      organizationId: adminContext.organizationId,
      principal: { id: principalId as Principal["id"], kind: "user", verifiedContactEmail: email, permissions: ["onboarding.start"] },
      now: adminContext.now,
    };
    await withOrganization(this.appDatabase, contractorContext, async (_transaction, client) => {
      await client.query(
        `INSERT INTO access.contractor_memberships (organization_id, principal_id, invitation_id, granted_at)
         VALUES ($1, $2, $3, $4)`,
        [adminContext.organizationId, principalId, randomUUID(), adminContext.now],
      );
    });

    const onboarding = await this.wyatt.modules.onboarding.startContractorOnboarding(contractorContext, {
      workState: "Ontario",
      startDate: "2027-04-01",
    });
    if (!onboarding.ok) throw new Error(`Could not provision contractor onboarding (${onboarding.error.code})`);

    const assignments = [];
    for (const task of tasks) {
      const documentReferences = [randomUUID()];
      const engagementId = randomUUID();
      const instructions = `${task.instructions} ${task.documentLabel} is available using document reference ${documentReferences[0]}.`;
      const assigned = await this.wyatt.modules.onboarding.assignContractorDocumentReview(adminContext, {
        onboardingId: onboarding.value.id,
        engagementId,
        taskName: task.name,
        documentIds: documentReferences,
        instructions,
      });
      if (!assigned.ok) throw new Error(`Could not assign contractor document references (${assigned.error.code})`);
      assignments.push({ ...task, engagementId, documentReferences, instructions });
    }
    return { assignments, references: assignments.flatMap(({ documentReferences }) => documentReferences) };
  }

  get url(): string {
    if (!this.dashboardURL) throw new Error("Provision the linked contractor workspace first");
    return this.dashboardURL;
  }

  get documentReferences(): readonly string[] {
    return this.ownAssignments.flatMap(({ documentReferences }) => documentReferences);
  }

  get taskAssignments(): readonly {
    readonly name: string;
    readonly engagementId: string;
    readonly documentLabel: string;
    readonly documentReferences: readonly string[];
    readonly instructions: string;
  }[] {
    return this.ownAssignments;
  }

  get otherContractorTaskName(): string {
    if (!this.peerTask) throw new Error("Provision the other contractor assignment first");
    return this.peerTask.name;
  }

  get otherContractorTaskInstructions(): string {
    if (!this.peerTask) throw new Error("Provision the other contractor assignment first");
    return this.peerTask.instructions;
  }

  get otherContractorDocumentReference(): string {
    if (!this.peerReference) throw new Error("Provision the other contractor assignment first");
    return this.peerReference;
  }

  async close(): Promise<void> {
    const organizationId = this.organizationId;
    const owner = this.ownerDatabase;
    try {
      if (organizationId && owner) {
        await withOrganization(owner, { organizationId }, async (_transaction, client) => {
          await client.query("DELETE FROM onboarding.contractor_document_reviews WHERE organization_id = $1", [organizationId]);
          await client.query("DELETE FROM organization.workspaces WHERE organization_id = $1", [organizationId]);
        });
      }
    } finally {
      await Promise.all([owner?.close(), this.appDatabase?.close()]);
    }
  }
}
