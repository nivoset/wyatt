ALTER TABLE onboarding.contractor_document_reviews
  ADD COLUMN task_name text NOT NULL DEFAULT 'Review engagement documents'
  CHECK (char_length(btrim(task_name)) BETWEEN 1 AND 120);
