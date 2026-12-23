ALTER TABLE workforce.employee_profiles
  ADD COLUMN display_name text;

ALTER TABLE workforce.employee_profiles
  ADD CONSTRAINT employee_profile_display_name_valid
  CHECK (display_name IS NULL OR (length(trim(display_name)) BETWEEN 1 AND 160 AND display_name !~ '[[:cntrl:]]'));
