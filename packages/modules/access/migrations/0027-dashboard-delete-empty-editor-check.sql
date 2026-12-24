DROP POLICY workspace_dashboard_personal_layouts_delete ON access.workspace_dashboard_personal_layouts;

CREATE POLICY workspace_dashboard_personal_layouts_delete ON access.workspace_dashboard_personal_layouts
  FOR DELETE
  USING (
    organization_id = NULLIF(current_setting('app.organization_id', true), '')::uuid
    AND (
      principal_id = NULLIF(current_setting('app.principal_id', true), '')
      OR (
        widget_ids = '[]'::jsonb
        AND current_setting('app.dashboard_default_editor', true) = 'true'
      )
    )
  );
