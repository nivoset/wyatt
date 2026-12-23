import Link from "next/link";
import type { OrganizationId } from "@wyatt/kernel";
import { createWorkspaceExecutionContext, getWorkspaceAccount } from "@/server/workspace-auth";
import { resolveDashboardPermissions } from "@/server/workspace-dashboard-context";
import { getWyatt } from "@/server/wyatt";
import * as styles from "../page.css";
import { WorkspaceNavigation } from "../workspace-frame";
import * as frame from "../workspace-frame.css";
import * as dashboard from "./dashboard.css";
import { ContractorWork } from "./contractor-work";
import { EmployeeTimeAway } from "./employee-time-away";
import { HrEvidence } from "./hr-evidence";
import { EquipmentReview } from "./equipment-review";
import { ManagerTimeAway } from "./manager-time-away";
import { ContractorDocumentReviews } from "./contractor-document-reviews";
import { DashboardWidgetControls, type DashboardWidgetChoice } from "./dashboard-widget-controls";
import { SwitchAccountButton } from "./switch-account-button";
import { ContractorReminderReview } from "./contractor-reminder-review";

export async function LiveDashboard({
  organizationId,
  requestHeaders,
  evidenceRequestId,
  equipmentRequestId,
  timeAwayRequestId,
  documentReviewId,
  contractorReminderId,
}: {
  organizationId: OrganizationId;
  requestHeaders: Headers;
  evidenceRequestId?: string;
  equipmentRequestId?: string;
  timeAwayRequestId?: string;
  documentReviewId?: string;
  contractorReminderId?: string;
}) {
  const account = await getWorkspaceAccount(requestHeaders);
  if (!account) {
    return (
      <main className={styles.main}>
        <h1>Sign in required</h1>
        <Link href="/login">Sign in</Link>
      </main>
    );
  }
  if (!account.emailVerified) {
    return <main className={styles.main}><h1>Verify your contact email</h1></main>;
  }

  const context = await resolveDashboardPermissions(createWorkspaceExecutionContext(organizationId, account.principal));
  const { organization, access, workforce, onboarding } = getWyatt().modules;
  const [workspace, contractor, employee] = await Promise.all([
    organization.getWorkspace(context, {}),
    access.getContractorMembership(context, {}),
    workforce.getOwnEmployeeProfile(context, {}),
  ]);

  if (!workspace.ok && !contractor.ok && !employee.ok) {
    return (
      <main className={styles.main}>
        <h1>Workspace access unavailable</h1>
        <p>Wyatt could not verify your access to this dashboard.</p>
        <SwitchAccountButton />
      </main>
    );
  }

  const savedLayout = await access.getMyDashboardLayout(context, {});
  if (!savedLayout.ok) {
    return (
      <main className={styles.main}>
        <h1>Dashboard temporarily unavailable</h1>
        <p>Wyatt could not verify your dashboard layout. Try again later.</p>
      </main>
    );
  }
  const hasConfiguredLayout = savedLayout.value.configured;
  const includesWidget = (widgetId: string) => !hasConfiguredLayout || savedLayout.value.widgetIds.includes(widgetId as never);

  const canViewTimeAway = context.principal.permissions.includes("timekeeping.time_away.read.own");
  const canReviewEvidence = context.principal.permissions.includes("onboarding.employee.evidence.review");
  const canDecideAssignedTimeAway = context.principal.permissions.includes("timekeeping.time_away.assigned.decide");
  const canReadAssignedEquipment = context.principal.permissions.includes("procurement.request.read_assigned");
  const canManageWorkspaceRoles = context.principal.permissions.includes("access.workspace_roles.manage");
  const canPrepareContractorReminder = context.principal.permissions.includes("onboarding.contractor.reminder.prepare");
  const contractorOnboarding = contractor.ok ? await onboarding.listOwnContractorOnboardings(context, {}) : undefined;
  const widgetCatalog: DashboardWidgetChoice[] = [
    ...(employee.ok ? [{ id: "my-work-profile", name: "My work profile" }] : []),
    ...(employee.ok && canViewTimeAway ? [{ id: "my-time-off", name: "My time off" }] : []),
    ...(employee.ok && canReviewEvidence ? [{ id: "employee-evidence-review", name: "Employee evidence review" }] : []),
    ...(canReadAssignedEquipment ? [{ id: "equipment-review-queue", name: "Equipment approval queue" }] : []),
    ...(canDecideAssignedTimeAway ? [{ id: "team-time-off-review", name: "Team time-off review" }] : []),
    ...(contractor.ok ? [{ id: "contractor-work", name: "Contractor work" }] : []),
  ];
  const selectedWidgetIds = new Set<string>(hasConfiguredLayout
    ? savedLayout.value.widgetIds
    : widgetCatalog.map(({ id }) => id));
  const currentWidgets = widgetCatalog.filter(({ id }) => selectedWidgetIds.has(id));
  const availableWidgets = widgetCatalog.filter(({ id }) => !selectedWidgetIds.has(id));

  return (
    <div className={frame.shell}>
      <WorkspaceNavigation homeHref="/dashboard" navigationLabel="Dashboard navigation" navigation={
        <>
          <a className={frame.navLink} href="#dashboard-overview">Overview</a>
          {contractor.ok && <Link className={frame.navLink} href="/onboarding/contractor">Onboarding</Link>}
          {canManageWorkspaceRoles && <Link className={frame.navLink} href="/settings/workspace-roles">Workspace roles</Link>}
          <Link className={frame.navLink} href="/settings/connected-accounts">Connected accounts</Link>
        </>
      } />
      <main className={dashboard.main} id="dashboard-overview">
        <header className={styles.header}>
          <h1 className={styles.title}>{workspace.ok ? workspace.value.name : "My dashboard"}</h1>
        </header>
        {workspace.ok && (
          <section className={styles.workspaceCard} aria-labelledby="workspace-details-title">
            <h2 className={styles.cardTitle} id="workspace-details-title">Workspace details</h2>
            <p className={styles.cardMeta}>Primary operating jurisdiction: {workspace.value.primaryOperatingJurisdiction}</p>
            <Link className={styles.publicHomeLink} href="/">Open workspace overview</Link>
          </section>
        )}
        <DashboardWidgetControls current={currentWidgets} available={availableWidgets} />
        {employee.ok && includesWidget("my-work-profile") && (
          <section className={styles.workspaceCard} aria-labelledby="work-profile-title" id="dashboard-widget-my-work-profile">
            <h2 className={styles.cardTitle} id="work-profile-title">My work profile</h2>
            <p className={styles.cardMeta}>{employee.value.jobTitle}</p>
            {employee.value.workLocation && <p className={styles.cardMeta}>{employee.value.workLocation}</p>}
          </section>
        )}
        {employee.ok && canViewTimeAway && includesWidget("my-time-off") && <EmployeeTimeAway context={context} />}
        {employee.ok && canReviewEvidence && includesWidget("employee-evidence-review") && <HrEvidence context={context} requestId={evidenceRequestId} />}
        {canReadAssignedEquipment && (includesWidget("equipment-review-queue") || equipmentRequestId !== undefined) && (
          <EquipmentReview context={context} requestId={equipmentRequestId} />
        )}
        {canDecideAssignedTimeAway && includesWidget("team-time-off-review") && <ManagerTimeAway context={context} requestId={timeAwayRequestId} />}
        {contractor.ok && includesWidget("contractor-work") && <ContractorDocumentReviews context={context} reviewId={documentReviewId} />}
        {canPrepareContractorReminder && <ContractorReminderReview context={context} contractorPrincipalId={contractorReminderId} />}
        {contractor.ok && contractorOnboarding && includesWidget("contractor-work") && (
          <ContractorWork membership={contractor.value} onboarding={contractorOnboarding} />
        )}
      </main>
    </div>
  );
}
