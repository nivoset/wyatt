# DEC-0012: Personal dashboard customization and workspace defaults

Status: proposed
Authority: human
Decision owner: human
Recorded: 2026-12-22
Affected: [customizable-dashboard.feature](../../e2e/features/customizable-dashboard.feature)

## Context

Wyatt's dashboard should describe the information and actions available on existing product pages, not introduce new ERP business screens. Workspaces need a useful shared starting layout while allowing each person to adapt their own dashboard. Widget availability must respect that person's permissions.

## Proposed decision

1. Each workspace has a shared default dashboard widget layout.
2. A person can add and remove widgets from their own dashboard.
3. A person can add or view only widgets permitted by their current permissions. Losing permission removes access to widget content, even if that widget was previously on their dashboard.
4. Personal dashboard changes affect neither business records, another person's dashboard, nor the workspace default.
5. Changing the workspace default does not overwrite an existing personal layout.

These are proposed behaviors pending human validation. The Gherkin scenarios are drafts, not accepted policy or implemented behavior.

## Scope boundary

Widgets surface existing page content and actions; this decision does not define new business capabilities or screens. It does not decide widget ordering, sizing, layout limits, how an administrator edits defaults, or how users reset a personal layout. Those details remain open until needed to validate a user-visible flow.
