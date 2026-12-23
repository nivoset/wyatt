# DEC-0013: Contractor reminder preview and authorization

Status: accepted for the contractor reminder preview scenarios.

Workspace administrators with the dedicated `onboarding.contractor.reminder.prepare` capability may review an assigned contractor's outstanding onboarding tasks. The preview obtains the contractor name and destination address from the redeemed invitation linked to that contractor's membership in the current workspace. It shows task names and context inside Wyatt only.

The email body is generic and contains no task names, evidence details, or case context. Preparing or cancelling the preview does not enqueue an email and does not change onboarding progress. Email delivery remains outside this preview flow; the visible Send control is unavailable until a separately authorized delivery operation exists.

The service rechecks the current-workspace membership, invitation redemption, pending onboarding record, and assigned task rows for each preview request. A caller without the dedicated capability, a target outside the current workspace, or a target without outstanding assigned tasks receives no reminder details.
