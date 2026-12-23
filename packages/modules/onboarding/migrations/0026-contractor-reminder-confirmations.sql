CREATE TABLE onboarding.contractor_reminder_confirmations (
  organization_id uuid NOT NULL REFERENCES organization.workspaces(organization_id) ON DELETE CASCADE,
  id uuid NOT NULL,
  contractor_principal_id text NOT NULL CHECK (length(btrim(contractor_principal_id)) > 0),
  confirmed_at timestamptz NOT NULL,
  PRIMARY KEY (organization_id, id)
);

ALTER TABLE onboarding.contractor_reminder_confirmations ENABLE ROW LEVEL SECURITY;
ALTER TABLE onboarding.contractor_reminder_confirmations FORCE ROW LEVEL SECURITY;

CREATE POLICY contractor_reminder_confirmation_tenant_scope
  ON onboarding.contractor_reminder_confirmations
  USING (organization_id = NULLIF(current_setting('app.organization_id', true), '')::uuid)
  WITH CHECK (organization_id = NULLIF(current_setting('app.organization_id', true), '')::uuid);

GRANT SELECT, INSERT ON onboarding.contractor_reminder_confirmations TO wyatt_app;
