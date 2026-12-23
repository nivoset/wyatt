import { randomUUID } from "node:crypto";
import { createDatabase, withOrganization } from "@wyatt/db";
import type { Database } from "@wyatt/db";
import type { ExecutionContext, OrganizationId, Principal } from "@wyatt/kernel";
import type { WorkspaceRoleId } from "@wyatt/access/contracts";
import { workspaceHost, type Workspace } from "@wyatt/organization/contracts";
import { accessMigrations } from "@wyatt/access/migrations";
import { organizationMigrations } from "@wyatt/organization/migrations";
import { workforceMigrations } from "@wyatt/workforce/migrations";
import { timekeepingMigrations } from "@wyatt/timekeeping/migrations";
import { onboardingMigrations } from "@wyatt/onboarding/migrations";
import { procurementMigrations } from "@wyatt/procurement/migrations";
import { migrateModule } from "@wyatt/db/migrate";
import { createWyattApplication, type WyattApplication } from "@wyatt/service";
import type { Page } from "@playwright/test";
import type { AuthScenario } from "./auth-scenario";

/** Real, persisted tenant setup for the signed-in dashboard acceptance scenarios. */
export class DashboardAcceptanceScenario {
  wyatt?: WyattApplication;
  actor?: ExecutionContext;
  owner?: ExecutionContext;
  private ownerDatabase?: Database;
  private appDatabase?: ReturnType<typeof createDatabase>;
  private readonly organizationIds: OrganizationId[] = [];
  private readonly workspaceURLs = new Map<string, string>();
  private readonly workspaceOwners = new Map<string, ExecutionContext>();
  private readonly equipmentRequestIds = new Map<string, string>();
  private readonly roleMemberIds = new Map<string, Principal["id"]>();
  private dashboardURL?: string;
  private configuredDefaultWidgetIds: readonly string[] = [];
  private peerPrincipal?: Principal;

  async signInAsInitialAdministrator(page: Page, authScenario: AuthScenario, name = "Harbor Works"): Promise<void> {
    await authScenario.useMatchingVerifiedEmail();
    await authScenario.signUpWithProvider("development-github");
    const response = await page.request.get(new URL("/api/auth/get-session", page.url()).toString());
    if (!response.ok()) throw new Error(`Could not read verified administrator account (${response.status()})`);
    const session = await response.json() as { user?: { id?: string; email?: string; emailVerified?: boolean } };
    const user = session.user;
    if (!user?.id || !user.email || user.emailVerified !== true) {
      throw new Error("Workspace setup requires a verified provider account");
    }

    const ownerUrl = process.env.DATABASE_OWNER_URL;
    const appUrl = process.env.DATABASE_APP_URL;
    const baseDomain = process.env.WYATT_ORGANIZATION_BASE_DOMAIN ?? "localtest.me";
    if (!ownerUrl || !appUrl) throw new Error("DATABASE_OWNER_URL and DATABASE_APP_URL are required for dashboard acceptance setup");
    await migrateModule(ownerUrl, "organization", organizationMigrations);
    await migrateModule(ownerUrl, "access", accessMigrations);
    this.ownerDatabase = createDatabase(ownerUrl);
    this.appDatabase = createDatabase(appUrl);
    this.wyatt = createWyattApplication({ database: this.appDatabase, organizationBaseDomain: baseDomain });

    const administrator: Principal = {
      id: user.id as Principal["id"],
      kind: "user",
      verifiedContactEmail: user.email,
      permissions: ["organization.create"],
    };
    const created = await this.wyatt.bootstrap.organization.createWorkspace(administrator, {
      name,
      primaryOperatingJurisdiction: "Ontario, Canada",
    });
    if (!created.ok) throw new Error(`Could not provision administrator workspace (${created.error.code})`);
    this.organizationIds.push(created.value.id);
    this.owner = { organizationId: created.value.id, principal: administrator, now: new Date() };
    this.actor = this.owner;
    const url = new URL("/", page.url());
    url.hostname = created.value.host;
    this.dashboardURL = url.toString();
    this.workspaceURLs.set(name, this.dashboardURL);
    this.workspaceOwners.set(name, this.owner);
    await page.goto(this.dashboardURL);
  }

  async signIn(
    page: Page,
    authScenario: AuthScenario,
    roleId: WorkspaceRoleId = "employee",
    profile?: { readonly jobTitle: string; readonly workLocation: string; readonly occupation: string },
  ): Promise<string> {
    await authScenario.useMatchingVerifiedEmail();
    await authScenario.signUpWithProvider("development-github");
    const response = await page.request.get(new URL("/api/auth/get-session", page.url()).toString());
    if (!response.ok()) throw new Error(`Could not read verified dashboard account (${response.status()})`);
    const session = await response.json() as { user?: { id?: string; email?: string; emailVerified?: boolean } };
    const user = session.user;
    if (!user?.id || !user.email || user.emailVerified !== true) {
      throw new Error("Dashboard acceptance requires a verified provider account");
    }
    await this.provisionLinkedEmployee({ id: user.id, email: user.email }, roleId, profile);
    await this.open(page);
    return this.url;
  }

  async provisionLinkedEmployee(
    employee: { id: string; email: string },
    roleId: WorkspaceRoleId = "employee",
    employeeDetails?: { readonly jobTitle: string; readonly workLocation: string; readonly occupation: string },
  ): Promise<string> {
    const ownerUrl = process.env.DATABASE_OWNER_URL;
    const appUrl = process.env.DATABASE_APP_URL;
    const baseDomain = process.env.WYATT_ORGANIZATION_BASE_DOMAIN ?? "localtest.me";
    if (!ownerUrl || !appUrl) throw new Error("DATABASE_OWNER_URL and DATABASE_APP_URL are required for dashboard acceptance setup");

    await migrateModule(ownerUrl, "organization", organizationMigrations);
    await migrateModule(ownerUrl, "workforce", workforceMigrations);
    await migrateModule(ownerUrl, "access", accessMigrations);
    await migrateModule(ownerUrl, "timekeeping", timekeepingMigrations);
    await migrateModule(ownerUrl, "onboarding", onboardingMigrations);
    await migrateModule(ownerUrl, "procurement", procurementMigrations);
    this.ownerDatabase = createDatabase(ownerUrl);
    this.appDatabase = createDatabase(appUrl);
    const wyatt = createWyattApplication({ database: this.appDatabase, organizationBaseDomain: baseDomain });
    this.wyatt = wyatt;

    const administrator: Principal = {
      id: `dashboard-admin-${randomUUID()}` as Principal["id"],
      kind: "user",
      verifiedContactEmail: `dashboard-admin-${randomUUID()}@wyatt.test`,
      permissions: [
        "organization.create",
        "workforce.employee_profile.create",
        "workforce.employee_profile.account_link",
        "timekeeping.time_away.policy.register",
        "timekeeping.time_away.assignment.create",
        "onboarding.employee.prepare",
      ],
    };
    const created = await wyatt.bootstrap.organization.createWorkspace(administrator, {
      name: "Harbor Works",
      primaryOperatingJurisdiction: "Ontario, Canada",
    });
    if (!created.ok) throw new Error(`Could not provision dashboard workspace (${created.error.code})`);
    const workspace = created.value as Workspace;
    this.organizationIds.push(workspace.id);
    const adminContext: ExecutionContext = { organizationId: workspace.id, principal: administrator, now: new Date() };
    this.owner = adminContext;

    const profile = await wyatt.modules.workforce.createEmployeeProfile(adminContext, {
      personId: randomUUID(),
      role: employeeDetails?.occupation ?? "Staff",
      managerId: "dashboard-acceptance-manager",
      ...(employeeDetails ? { workLocation: employeeDetails.workLocation } : {}),
      engagementCategory: "employee",
      occupation: employeeDetails?.occupation ?? "Office administrator",
      jobTitle: employeeDetails?.jobTitle ?? "Office administrator",
    });
    if (!profile.ok) throw new Error(`Could not provision employee profile (${profile.error.code})`);
    const employeePrincipal = {
      id: employee.id as Principal["id"],
      kind: "user" as const,
      verifiedContactEmail: employee.email,
      permissions: [],
    };
    const linked = await wyatt.modules.workforce.linkEmployeeProfileAccount(adminContext, {
      employeeProfileId: profile.value.id,
      employeePrincipalId: employeePrincipal.id,
    });
    if (!linked.ok) throw new Error(`Could not link employee account (${linked.error.code})`);

    const peerPrincipal: Principal = {
      id: `dashboard-peer-${randomUUID()}` as Principal["id"],
      kind: "user",
      verifiedContactEmail: `dashboard-peer-${randomUUID()}@wyatt.test`,
      permissions: [],
    };
    const peerProfile = await wyatt.modules.workforce.createEmployeeProfile(adminContext, {
      personId: randomUUID(),
      role: "Staff",
      managerId: "dashboard-acceptance-manager",
      engagementCategory: "employee",
      occupation: "Office administrator",
      jobTitle: "Office administrator",
    });
    if (!peerProfile.ok) throw new Error(`Could not provision peer employee profile (${peerProfile.error.code})`);
    const peerLinked = await wyatt.modules.workforce.linkEmployeeProfileAccount(adminContext, {
      employeeProfileId: peerProfile.value.id,
      employeePrincipalId: peerPrincipal.id,
    });
    if (!peerLinked.ok) throw new Error(`Could not link peer employee account (${peerLinked.error.code})`);
    this.peerPrincipal = peerPrincipal;

    for (const peerRole of ["employee", "hr-reviewer"] as const) {
      const peerGrant = await wyatt.modules.access.grantWorkspaceRole(adminContext, {
        targetPrincipalId: peerPrincipal.id,
        roleId: peerRole,
      });
      if (!peerGrant.ok) throw new Error(`Could not grant peer role ${peerRole} (${peerGrant.error.code})`);
    }
    const peerPermissions = await wyatt.modules.access.getOwnWorkspacePermissions({
      ...adminContext,
      principal: peerPrincipal,
    }, {});
    if (!peerPermissions.ok) throw new Error(`Could not resolve peer access (${peerPermissions.error.code})`);
    this.peerPrincipal = { ...peerPrincipal, permissions: peerPermissions.value };

    const role = await wyatt.modules.access.grantWorkspaceRole(adminContext, {
      targetPrincipalId: employeePrincipal.id,
      roleId,
    });
    if (!role.ok) throw new Error(`Could not grant employee dashboard access (${role.error.code})`);
    const resolvedPermissions = await wyatt.modules.access.getOwnWorkspacePermissions({
      ...adminContext,
      principal: employeePrincipal,
    }, {});
    if (!resolvedPermissions.ok) throw new Error(`Could not resolve employee dashboard access (${resolvedPermissions.error.code})`);
    this.actor = { ...adminContext, principal: { ...employeePrincipal, permissions: resolvedPermissions.value } };
    const policy = await wyatt.modules.timekeeping.registerTimeAwayPolicy(adminContext, {
      policyReference: "paid-time-off",
    });
    if (!policy.ok) throw new Error(`Could not register the time-off policy (${policy.error.code})`);

    const host = workspaceHost(workspace.id, baseDomain);
    const appOrigin = process.env.WYATT_E2E_AUTH_URL ?? process.env.BETTER_AUTH_URL ?? "http://localhost:3101";
    const url = new URL("/dashboard", appOrigin);
    url.hostname = host;
    this.dashboardURL = url.toString();
    this.workspaceURLs.set(workspace.name, this.dashboardURL);
    this.workspaceOwners.set(workspace.name, adminContext);
    return this.dashboardURL;
  }

  get url(): string {
    if (!this.dashboardURL) throw new Error("Provision the linked employee workspace first");
    return this.dashboardURL;
  }

  async setWorkspaceDefault(widgetIds: readonly string[]): Promise<void> {
    if (!this.wyatt || !this.owner) throw new Error("Provision the dashboard workspace first");
    const result = await this.wyatt.modules.access.setWorkspaceDashboardDefault(this.owner, { widgetIds });
    if (!result.ok) throw new Error(`Could not configure the dashboard default (${result.error.code})`);
    this.configuredDefaultWidgetIds = [...widgetIds];
  }

  workspaceDefault(): readonly string[] {
    return this.configuredDefaultWidgetIds;
  }

  async setPersonalLayout(widgetIds: readonly string[]): Promise<void> {
    if (!this.wyatt || !this.actor) throw new Error("Provision the dashboard account first");
    const result = await this.wyatt.modules.access.saveMyDashboardLayout(this.actor, { widgetIds });
    if (!result.ok) throw new Error(`Could not save the personal dashboard layout (${result.error.code})`);
  }

  async grantRole(roleId: string): Promise<void> {
    if (!this.wyatt || !this.owner || !this.actor) throw new Error("Provision the dashboard account first");
    const granted = await this.wyatt.modules.access.grantWorkspaceRole(this.owner, {
      targetPrincipalId: this.actor.principal.id,
      roleId,
    });
    if (!granted.ok) throw new Error(`Could not grant dashboard role (${granted.error.code})`);
    await this.refreshActorPermissions();
  }

  async revokeRole(roleId: string): Promise<void> {
    if (!this.wyatt || !this.owner || !this.actor) throw new Error("Provision the dashboard account first");
    const revoked = await this.wyatt.modules.access.revokeWorkspaceRole(this.owner, {
      targetPrincipalId: this.actor.principal.id,
      roleId,
    });
    if (!revoked.ok) throw new Error(`Could not revoke dashboard role (${revoked.error.code})`);
    await this.refreshActorPermissions();
  }

  private async refreshActorPermissions(): Promise<void> {
    if (!this.wyatt || !this.actor) throw new Error("Provision the dashboard account first");
    const permissions = await this.wyatt.modules.access.getOwnWorkspacePermissions(this.actor, {});
    if (!permissions.ok) throw new Error(`Could not resolve dashboard permissions (${permissions.error.code})`);
    this.actor = { ...this.actor, principal: { ...this.actor.principal, permissions: permissions.value } };
  }

  async open(page: Page): Promise<void> {
    await page.goto(this.url);
  }

  async createWorkspace(name: string): Promise<ExecutionContext> {
    if (!this.wyatt || !this.owner) throw new Error("Provision the dashboard workspace first");
    const administrator: Principal = {
      id: `dashboard-admin-${randomUUID()}` as Principal["id"],
      kind: "user",
      verifiedContactEmail: `dashboard-admin-${randomUUID()}@wyatt.test`,
      permissions: ["organization.create", "workforce.employee_profile.create", "workforce.employee_profile.account_link"],
    };
    const created = await this.wyatt.bootstrap.organization.createWorkspace(administrator, {
      name,
      primaryOperatingJurisdiction: "Ontario, Canada",
    });
    if (!created.ok) throw new Error(`Could not provision workspace ${name} (${created.error.code})`);
    const workspace = created.value as Workspace;
    this.organizationIds.push(workspace.id);
    const context: ExecutionContext = { organizationId: workspace.id, principal: administrator, now: new Date() };
    const url = new URL("/dashboard", process.env.WYATT_E2E_AUTH_URL ?? process.env.BETTER_AUTH_URL ?? "http://localhost:3101");
    url.hostname = workspaceHost(workspace.id, process.env.WYATT_ORGANIZATION_BASE_DOMAIN ?? "localtest.me");
    this.workspaceURLs.set(name, url.toString());
    this.workspaceOwners.set(name, context);
    return context;
  }

  async createWorkspaceForCurrentUser(name: string): Promise<void> {
    const actor = this.actor;
    const wyatt = this.wyatt;
    if (!actor || !wyatt) throw new Error("Provision the dashboard account first");
    const owner = await this.createWorkspace(name);
    const profile = await wyatt.modules.workforce.createEmployeeProfile(owner, {
      personId: randomUUID(),
      role: "Staff",
      managerId: "dashboard-acceptance-manager",
      engagementCategory: "employee",
      occupation: "Office administrator",
      jobTitle: "Office administrator",
    });
    if (!profile.ok) throw new Error(`Could not provision the second workspace profile (${profile.error.code})`);
    const linked = await wyatt.modules.workforce.linkEmployeeProfileAccount(owner, {
      employeeProfileId: profile.value.id,
      employeePrincipalId: actor.principal.id,
    });
    if (!linked.ok) throw new Error(`Could not link the account to ${name} (${linked.error.code})`);
    const granted = await wyatt.modules.access.grantWorkspaceRole(owner, {
      targetPrincipalId: actor.principal.id,
      roleId: "employee",
    });
    if (!granted.ok) throw new Error(`Could not grant dashboard access in ${name} (${granted.error.code})`);
  }

  async setWorkspaceDefaultIn(name: string, widgetIds: readonly string[]): Promise<void> {
    const owner = this.workspaceOwners.get(name);
    const wyatt = this.wyatt;
    if (!owner || !wyatt) throw new Error(`Workspace ${name} has not been provisioned`);
    const result = await wyatt.modules.access.setWorkspaceDashboardDefault(owner, { widgetIds });
    if (!result.ok) throw new Error(`Could not configure the ${name} dashboard default (${result.error.code})`);
  }

  async seedAssignedEquipmentRequest(workspaceName: string, item: string, approverPrincipalId: Principal["id"]): Promise<string> {
    const owner = this.workspaceOwners.get(workspaceName);
    const wyatt = this.wyatt;
    if (!owner || !wyatt) throw new Error(`Workspace ${workspaceName} has not been provisioned`);
    const requester: Principal = {
      id: `dashboard-requester-${randomUUID()}` as Principal["id"],
      kind: "user",
      verifiedContactEmail: `dashboard-requester-${randomUUID()}@wyatt.test`,
      permissions: ["procurement.request.create", "procurement.request.assign"],
    };
    const submitted = await wyatt.modules.procurement.submitBusinessNeedRequest({ ...owner, principal: requester }, {
      item,
      quantity: 1,
      workSite: "Harbor office",
      requestedDeliveryDate: "2027-04-20",
      purpose: "Synthetic dashboard acceptance fixture",
      requestingTeam: "Facilities",
    });
    if (!submitted.ok) throw new Error(`Could not create synthetic ${item} request (${submitted.error.code})`);
    const assigned = await wyatt.modules.procurement.assignBusinessNeedRequest({ ...owner, principal: requester }, {
      requestId: submitted.value.id,
      approverPrincipalId,
    });
    if (!assigned.ok) throw new Error(`Could not assign synthetic ${item} request (${assigned.error.code})`);
    this.equipmentRequestIds.set(`${workspaceName}:${item}`, submitted.value.id);
    return submitted.value.id;
  }

  async seedTimeAwayRequest(startDate: string, endDate: string): Promise<void> {
    const actor = this.actor;
    const wyatt = this.wyatt;
    if (!actor || !wyatt) throw new Error("Provision the dashboard account first");
    const submitted = await wyatt.modules.timekeeping.submitTimeAwayRequest(actor, {
      requestReference: `dashboard-${randomUUID()}`,
      policyReference: "paid-time-off",
      startDate,
      endDate,
    });
    if (!submitted.ok) throw new Error(`Could not create synthetic time-off request (${submitted.error.code})`);
  }

  async reassignSeededEquipmentRequest(workspaceName: string, item: string, approverPrincipalId: Principal["id"]): Promise<void> {
    const owner = this.workspaceOwners.get(workspaceName);
    const wyatt = this.wyatt;
    const requestId = this.equipmentRequestIds.get(`${workspaceName}:${item}`);
    if (!owner || !wyatt || !requestId) throw new Error(`Synthetic ${item} request in ${workspaceName} has not been provisioned`);
    const requester: Principal = {
      id: `dashboard-requester-${randomUUID()}` as Principal["id"],
      kind: "user",
      verifiedContactEmail: `dashboard-requester-${randomUUID()}@wyatt.test`,
      permissions: ["procurement.request.assign"],
    };
    const assigned = await wyatt.modules.procurement.assignBusinessNeedRequest({ ...owner, principal: requester }, {
      requestId,
      approverPrincipalId,
    });
    if (!assigned.ok) throw new Error(`Could not reassign synthetic ${item} request (${assigned.error.code})`);
  }

  async openWorkspace(page: Page, name: string): Promise<void> {
    const url = this.workspaceURLs.get(name);
    if (!url) throw new Error(`Workspace ${name} has not been provisioned`);
    await page.goto(url);
  }

  async hasActiveRoleAssignments(name: string): Promise<boolean> {
    const owner = this.workspaceOwners.get(name);
    const wyatt = this.wyatt;
    if (!owner || !wyatt) throw new Error(`Workspace ${name} has not been provisioned`);
    const result = await wyatt.modules.access.listWorkspaceRoleAssignments(owner, {});
    if (!result.ok) throw new Error(`Could not read fixture role assignments in ${name} (${result.error.code})`);
    return result.value.length > 0;
  }

  peer(): Principal {
    if (!this.peerPrincipal) throw new Error("Provision the linked employee first");
    return this.peerPrincipal;
  }

  async seedLinkedRoleMember(email: string): Promise<Principal["id"]> {
    const owner = this.owner;
    const wyatt = this.wyatt;
    if (!owner || !wyatt) throw new Error("Provision the initial administrator workspace first");
    const principalId = email as Principal["id"];
    if (this.roleMemberIds.has(email)) return principalId;
    const provisioningContext: ExecutionContext = {
      ...owner,
      principal: {
        ...owner.principal,
        permissions: [
          ...owner.principal.permissions,
          "workforce.employee_profile.create",
          "workforce.employee_profile.account_link",
        ],
      },
    };
    const profile = await wyatt.modules.workforce.createEmployeeProfile(provisioningContext, {
      personId: randomUUID(),
      role: "Staff",
      managerId: "workspace-role-acceptance-manager",
      engagementCategory: "employee",
      occupation: "Office administrator",
      jobTitle: "Office administrator",
    });
    if (!profile.ok) throw new Error(`Could not create linked role fixture (${profile.error.code})`);
    const linked = await wyatt.modules.workforce.linkEmployeeProfileAccount(provisioningContext, {
      employeeProfileId: profile.value.id,
      employeePrincipalId: principalId,
    });
    if (!linked.ok) throw new Error(`Could not link role fixture (${linked.error.code})`);
    this.roleMemberIds.set(email, principalId);
    return principalId;
  }

  async grantRoleToMember(email: string, roleId: WorkspaceRoleId): Promise<void> {
    const owner = this.owner;
    const wyatt = this.wyatt;
    const targetPrincipalId = this.roleMemberIds.get(email);
    if (!owner || !wyatt || !targetPrincipalId) throw new Error(`Linked role fixture ${email} has not been provisioned`);
    const grant = await wyatt.modules.access.grantWorkspaceRole(owner, { targetPrincipalId, roleId });
    if (!grant.ok) throw new Error(`Could not grant ${roleId} to ${email} (${grant.error.code})`);
  }

  async memberHasRole(email: string, roleId: WorkspaceRoleId): Promise<boolean> {
    const owner = this.owner;
    const wyatt = this.wyatt;
    const targetPrincipalId = this.roleMemberIds.get(email);
    if (!owner || !wyatt || !targetPrincipalId) throw new Error(`Linked role fixture ${email} has not been provisioned`);
    const assignments = await wyatt.modules.access.listWorkspaceRoleAssignments(owner, {});
    if (!assignments.ok) throw new Error(`Could not read role assignments (${assignments.error.code})`);
    return assignments.value.some((assignment) => assignment.targetPrincipalId === targetPrincipalId && assignment.roleId === roleId);
  }

  roleMemberContext(email: string): ExecutionContext {
    const owner = this.owner;
    const principalId = this.roleMemberIds.get(email);
    if (!owner || !principalId) throw new Error(`Linked role fixture ${email} has not been provisioned`);
    return {
      ...owner,
      principal: {
        id: principalId,
        kind: 'user',
        permissions: [],
        verifiedContactEmail: email,
      },
    };
  }

  roleMemberPrincipalId(email: string): Principal['id'] | undefined {
    return this.roleMemberIds.get(email);
  }

  async workspaceAdministratorContext(): Promise<ExecutionContext> {
    const owner = this.owner;
    const wyatt = this.wyatt;
    if (!owner || !wyatt) throw new Error("Provision the initial administrator workspace first");
    const initialPermissions = await wyatt.modules.access.getOwnWorkspacePermissions(owner, {});
    if (initialPermissions.ok && initialPermissions.value.includes('access.workspace_roles.manage')) return owner;
    for (const email of this.roleMemberIds.keys()) {
      const context = this.roleMemberContext(email);
      const permissions = await wyatt.modules.access.getOwnWorkspacePermissions(context, {});
      if (permissions.ok && permissions.value.includes('access.workspace_roles.manage')) return context;
    }
    throw new Error("No active workspace administrator remains in the fixture");
  }

  async close(): Promise<void> {
    const owner = this.ownerDatabase;
    try {
      if (owner) {
        for (const organizationId of this.organizationIds.reverse()) {
          await withOrganization(owner, { organizationId }, async (_transaction, client) => {
            await client.query("DELETE FROM timekeeping.time_away_requests WHERE organization_id = $1", [organizationId]);
            await client.query("DELETE FROM timekeeping.time_away_policies WHERE organization_id = $1", [organizationId]);
            await client.query("DELETE FROM access.workspace_role_events WHERE organization_id = $1", [organizationId]);
            await client.query("DELETE FROM workforce.employee_profile_account_links WHERE organization_id = $1", [organizationId]);
            await client.query("DELETE FROM workforce.employee_profiles WHERE organization_id = $1", [organizationId]);
            await client.query("DELETE FROM organization.workspaces WHERE organization_id = $1", [organizationId]);
          });
        }
      }
    } finally {
      await Promise.all([owner?.close(), this.appDatabase?.close()]);
      this.owner = undefined;
      this.wyatt = undefined;
      this.actor = undefined;
      this.peerPrincipal = undefined;
    }
  }
}
