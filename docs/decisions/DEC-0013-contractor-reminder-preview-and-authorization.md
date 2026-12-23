# DEC-0013: Contractor reminder preview and authorization

Status: accepted for the contractor reminder preview scenarios.

Workspace administrators with the dedicated `onboarding.contractor.reminder.send` capability may review an assigned contractor's outstanding onboarding tasks. The preview obtains the contractor name and destination address from the redeemed invitation linked to that contractor's membership in the current workspace. It shows task names and context inside Wyatt only.

The email body is generic and contains no task names, evidence details, or case context. Preparing or cancelling the preview does not enqueue an email and does not change onboarding progress. Confirm checks the dedicated permission again, refreshes current workspace membership and outstanding assignments, and idempotently queues one generic reminder event. The worker sends only that generic message and removes the recipient from the stored outbox payload after delivery. Acceptance tests use a fake sender and synthetic queue; they do not send real email.

The service rechecks the current-workspace membership, invitation redemption, pending onboarding record, and assigned task rows for each preview and confirmation request. A caller without the dedicated capability, a target outside the current workspace, or a target without outstanding assigned tasks receives no reminder details and no queue event.
