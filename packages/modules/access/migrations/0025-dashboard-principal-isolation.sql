DROP POLICY workspace_dashboard_personal_layouts_scope ON access.workspace_dashboard_personal_layouts;

CREATE POLICY workspace_dashboard_personal_layouts_select ON access.workspace_dashboard_personal_layouts
  FOR SELECT
  USING (
    organization_id = NULLIF(current_setting('app.organization_id', true), '')::uuid
    AND principal_id = NULLIF(current_setting('app.principal_id', true), '')
  );

CREATE POLICY workspace_dashboard_personal_layouts_insert ON access.workspace_dashboard_personal_layouts
  FOR INSERT
  WITH CHECK (
    organization_id = NULLIF(current_setting('app.organization_id', true), '')::uuid
    AND principal_id = NULLIF(current_setting('app.principal_id', true), '')
  );

CREATE POLICY workspace_dashboard_personal_layouts_update ON access.workspace_dashboard_personal_layouts
  FOR UPDATE
  USING (
    organization_id = NULLIF(current_setting('app.organization_id', true), '')::uuid
    AND principal_id = NULLIF(current_setting('app.principal_id', true), '')
  )
  WITH CHECK (
    organization_id = NULLIF(current_setting('app.organization_id', true), '')::uuid
    AND principal_id = NULLIF(current_setting('app.principal_id', true), '')
  );

-- An authorized default update may clear another member's empty override so it can inherit the new layout.
CREATE POLICY workspace_dashboard_personal_layouts_delete ON access.workspace_dashboard_personal_layouts
  FOR DELETE
  USING (
    organization_id = NULLIF(current_setting('app.organization_id', true), '')::uuid
    AND (
      principal_id = NULLIF(current_setting('app.principal_id', true), '')
      OR widget_ids = '[]'::jsonb
    )
  );
