# DEC-0012 — Dashboard customization scope

**Status** — The requester chose personal layouts and shared workspace defaults. The detailed [widget examples](../../e2e/features/pages/customizable-dashboard.feature) remain drafts.

## Scope

The requester specified “Each workspace has a shared default widget layout” and “Users can add and remove widgets from their personal dashboard.” A shared layout alone would make one person's preferences affect colleagues. A purely personal layout would leave new members without a common starting point.

A member can change which widgets appear for their account in the current workspace. Adding or removing a widget leaves business records, colleagues' dashboards and the shared layout intact. Current permissions and assignments limit both the choices and the records or counts displayed. Selecting a widget cannot grant access.

## When the default changes

The proposal says “I recommend that changing workspace defaults does not overwrite existing personal layouts.” WIDGET-011–013 illustrate that recommendation. Members who have never customized follow the latest default. After an edit, a member keeps their own layout even if they remove the last widget. They may miss newly recommended widgets. Replacing every layout would distribute changes immediately but discard personal choices.

Human validation is still needed for this policy, including whether an empty layout counts as a choice. WIDGET-015 proposes respecting an explicit removal after access returns. WIDGET-016 covers a widget hidden solely by permission loss. The member can discover its current state and reach the queue without duplicating it. Whether that widget reappears automatically remains open, as do who may edit defaults and how to return to the default. No new role, settings page or business workflow is specified.

## Related contracts

[Page inventory](../../e2e/features/pages/README.md) · [Role workflows](../../e2e/features/dashboards/README.md) · [Account landing](../../e2e/features/authentication/account-landing.feature)
