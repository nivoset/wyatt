ALTER TABLE onboarding.employee_evidence
  ADD COLUMN case_reference text
  CHECK (case_reference IS NULL OR char_length(btrim(case_reference)) BETWEEN 1 AND 80);
