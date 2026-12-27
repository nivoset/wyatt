# Existing pages and dashboard widgets

The [page scenarios](page-content.feature) describe one representative state per experience. The public and workspace hosts serve different content at `/`, giving 16 experiences on 15 routes. Sign-in errors, invitation failures and other states remain with their owning workflows. The [test-account previews](../test-account-sign-in.feature) use sample data and are separate from the live dashboard.

| Scenario | Route | What the visitor sees |
| --- | --- | --- |
| PAGE-001 | `/candidate-offer` | Offer terms, response deadline and choices |
| PAGE-002 | `/candidate-offer/responded` | Confirmation that the response was recorded |
| PAGE-003 | `/candidate-offer/unavailable` | Unavailable link and recruiter guidance |
| PAGE-004 | `/login` | Configured provider choices |
| PAGE-005 | `/onboarding/contractor` | Invitation access check while membership is pending |
| PAGE-006 | `/onboarding/organization` | Signed-in identity and create or join paths |
| PAGE-007 | `/onboarding/organization/create` | Workspace name and primary operating jurisdiction |
| PAGE-008 | `/onboarding/organization/join` | Invitation requirement and way back |
| PAGE-009 | `/` (public) | Product introduction, workspace creation, demo and sign-in |
| PAGE-010 | `/` (workspace) | Workspace identity, jurisdiction and administrator actions |
| PAGE-011 | `/settings/connected-accounts` | Provider connections and account actions |
| PAGE-012 | `/dashboard` | Live work profile and permitted time-off content |
| PAGE-013 | `/tracking` | Domain count, feature names and sample buttons |
| PAGE-014 | `/demo` | Harbor Works sample request from different roles |
| PAGE-015 | `/products` | Product areas, organization examples and cost factors |
| PAGE-016 | `/settings/workspace-roles` | Role grants and active assignments |

## Personal dashboard

A widget is a selectable part of the existing dashboard. Names are examples drawn from current dashboard content. The [customization scenarios](customizable-dashboard.feature) describe proposed behavior. They leave the [role workflows](../dashboards/README.md) and [account landing rules](../authentication/account-landing.feature) in place.

| Scenarios | Review focus |
| --- | --- |
| WIDGET-001–005 | Filter the default, available choices, saved widgets and queue contents by current access. |
| WIDGET-006–010 | Keep edits across visits while preserving records, other members' layouts and other workspaces. |
| WIDGET-011–013 | Check the [proposed default update policy](../../../docs/decisions/DEC-0012-dashboard-customization-scope.md), especially removal of the last widget. |
| WIDGET-014–016 | Reach widget choices by keyboard and recover after access returns. |

## Navigation and role tasks

The [workspace navigation drafts](workspace-navigation.feature) cover sign-in and Home for members and administrators (NAV-001–003), wrong-account recovery and contractor invitations (NAV-004–005), and the distinction between a preview and the interactive demo (NAV-006).

| Draft | Task | What to check |
| --- | --- | --- |
| [JOB-001–003](leave.feature) | Submit, approve and revisit time off | Two employees request the same dates. Verify the right request changes and a former approver cannot act. |
| [JOB-004–005, JOB-007](paperwork.feature) | Review starter paperwork | Distinguish namesakes, separate submitted and outstanding items and handle a reassigned case. |
| [JOB-006](paperwork.feature) | Locate a contractor document | Identify the correct task before opening it and use its instructions without marking it complete. |
| [JOB-008–009](equipment-and-access.feature) | Inspect a laptop request | Distinguish identical quantities by team and recover if the detail disappears. The task ends at inspection. |
| [JOB-010–011](equipment-and-access.feature) | Grant or revoke a workspace role | Identify a linked account without knowing its ID. Check that other grants survive revocation. |

These examples propose recognizable labels within the viewer’s existing access. Case references, team labels, account lookup and the preview link need human validation. The examples do not authorize a cross-workspace directory or new document permissions. Compare the [live workflow fixtures](../dashboards/README.md) with the separate [interactive demo](../public-demo.feature).

## Workspace role access

The [role access scenarios](workspace-navigation.feature) cover direct visits by non-administrators (NAV-007), denied grants and revocations (NAV-008–009), loss of authority while a panel is open (NAV-010), dashboard recovery (NAV-011) and administration scoped to one workspace (NAV-012). NAV-010 uses multiple workspace administrators and protects the last active administrator. The original browser scenario verifies a second administrator can retain access after the first loses it and that a stale panel submission is denied.

For NAV-008–010, check the saved assignment in a separate authorized session after the denial. Use a valid linked account and role so invalid input cannot explain the rejection.

## Validation

**Current validation:** all 12 NAV scenarios passed in the latest browser run. The dashboard and page-content acceptance cases have 44 previously verified browser passes across their combined suites. The workspace role service/integration checks pass, and the production build completes. JOB-010 is deliberately marked `@skip` at the requester's direction; its acceptance wording remains unchanged and the approved future lookup is workforce profile display name plus organization unit. JOB-001–009 are broader leave, paperwork and equipment workflows outside this page-content/dashboard implementation slice. Draft tags remain for human review. The tracking catalog reads feature folders, so it will include Pages and its feature names.
