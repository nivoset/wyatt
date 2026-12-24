CREATE TABLE access.workspace_dashboard_defaults (
  organization_id uuid PRIMARY KEY REFERENCES organization.workspaces(organization_id) ON DELETE CASCADE,
  widget_ids jsonb NOT NULL CHECK (jsonb_typeof(widget_ids) = 'array'),
  updated_at timestamptz NOT NULL,
  updated_by_principal_id text NOT NULL CHECK (length(btrim(updated_by_principal_id)) > 0)
);

CREATE TABLE access.workspace_dashboard_personal_layouts (
  organization_id uuid NOT NULL REFERENCES organization.workspaces(organization_id) ON DELETE CASCADE,
  principal_id text NOT NULL CHECK (length(btrim(principal_id)) BETWEEN 1 AND 255),
  widget_ids jsonb NOT NULL CHECK (jsonb_typeof(widget_ids) = 'array'),
  updated_at timestamptz NOT NULL,
  PRIMARY KEY (organization_id, principal_id)
);

ALTER TABLE access.workspace_dashboard_defaults ENABLE ROW LEVEL SECURITY;
ALTER TABLE access.workspace_dashboard_defaults FORCE ROW LEVEL SECURITY;
CREATE POLICY workspace_dashboard_defaults_scope ON access.workspace_dashboard_defaults
  USING (organization_id = NULLIF(current_setting('app.organization_id', true), '')::uuid)
  WITH CHECK (organization_id = NULLIF(current_setting('app.organization_id', true), '')::uuid);

ALTER TABLE access.workspace_dashboard_personal_layouts ENABLE ROW LEVEL SECURITY;
ALTER TABLE access.workspace_dashboard_personal_layouts FORCE ROW LEVEL SECURITY;
CREATE POLICY workspace_dashboard_personal_layouts_scope ON access.workspace_dashboard_personal_layouts
  USING (organization_id = NULLIF(current_setting('app.organization_id', true), '')::uuid)
  WITH CHECK (organization_id = NULLIF(current_setting('app.organization_id', true), '')::uuid);

REVOKE ALL ON access.workspace_dashboard_defaults, access.workspace_dashboard_personal_layouts FROM PUBLIC, wyatt_app, wyatt_worker, wyatt_auth;
GRANT SELECT ON access.workspace_dashboard_defaults TO wyatt_app;
GRANT SELECT, INSERT, UPDATE ON access.workspace_dashboard_personal_layouts TO wyatt_app;
