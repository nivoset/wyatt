ALTER TABLE access.workspace_role_events
  DROP CONSTRAINT IF EXISTS workspace_role_events_role_id_check,
  DROP CONSTRAINT IF EXISTS workspace_role_events_check,
  ADD CONSTRAINT workspace_role_events_role_id_check
    CHECK (role_id IN ('employee', 'hr-reviewer', 'line-manager', 'equipment-reviewer', 'workspace-admin'));

-- The initial administrator grant is recorded by that same principal during bootstrap.
-- User-initiated self grants remain rejected by the access application.
