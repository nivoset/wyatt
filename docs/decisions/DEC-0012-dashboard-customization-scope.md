# DEC-0012 — Dashboard customization scope

**Status** — The requester chose personal layouts and shared workspace defaults, with the empty-layout inheritance exception below. The detailed [widget examples](../../e2e/features/pages/customizable-dashboard.feature) remain drafts.

## Scope

The requester specified “Each workspace has a shared default widget layout” and “Users can add and remove widgets from their personal dashboard.” A shared layout alone would make one person's preferences affect colleagues. A purely personal layout would leave new members without a common starting point.

A member can change which widgets appear for their account in the current workspace. Adding or removing a widget leaves business records, colleagues' dashboards and the shared layout intact. Current permissions and assignments limit both the choices and the records or counts displayed. Selecting a widget cannot grant access.

## When the default changes

Members who have never customized follow the latest default. Non-empty personal layouts remain unchanged when an administrator updates the shared default. If a member removes their last widget, the dashboard stays empty until the workspace default next changes; at that point the empty personal override is cleared and the member inherits the new default. Saving the same widget list again is not a default change and leaves the empty dashboard alone. A default change does not refill the dashboard at the moment the final widget is removed.

Any active workspace administrator may edit the shared default, using the verified workspace role and existing workspace identity records. Workspaces may have multiple administrators; a role change cannot remove the last active administrator. Administrator changes and shared-default writes are serialized per workspace so a stale admin cannot update defaults after losing authority. Members currently have no separate “restore default” action; an empty layout resumes inheritance when an administrator next changes the default. WIDGET-015 proposes respecting an explicit removal after access returns. WIDGET-016 covers a widget hidden solely by permission loss. The member can discover its current state and reach the queue without duplicating it. No new role, settings page or business workflow is specified.

## Related contracts

[Page inventory](../../e2e/features/pages/README.md) · [Role workflows](../../e2e/features/dashboards/README.md) · [Account landing](../../e2e/features/authentication/account-landing.feature)
