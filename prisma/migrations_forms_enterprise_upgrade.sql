-- =========================================================================
-- Aurora Forms Studio Enterprise Upgrade Migration (Idempotent)
-- 1. Adds atomic customer_ref_seq column on forms
-- 2. Creates dedicated form_submissions & form_drafts tables
-- 3. Tightens RLS tenant isolation on forms, form_submissions, form_drafts
-- =========================================================================

ALTER TABLE "forms"
  ADD COLUMN IF NOT EXISTS "customer_ref_seq" INTEGER NOT NULL DEFAULT 1000;

CREATE TABLE IF NOT EXISTS "form_submissions" (
  "id" TEXT NOT NULL,
  "tenant_id" TEXT NOT NULL,
  "form_id" TEXT NOT NULL,
  "record_id" TEXT,
  "module_id" TEXT,
  "customer_ref" TEXT,
  "status" TEXT NOT NULL DEFAULT 'Submitted',
  "source" TEXT NOT NULL DEFAULT 'Public Form',
  "submitted_by_email" TEXT,
  "submitted_by_name" TEXT,
  "submitted_by_user_id" TEXT,
  "submitted_by_party_id" TEXT,
  "payment_status" TEXT,
  "payment_amount" DOUBLE PRECISION,
  "invoice_number" TEXT,
  "duration_seconds" INTEGER,
  "completed_steps" INTEGER,
  "data" JSONB NOT NULL DEFAULT '{}'::jsonb,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "form_submissions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "form_submissions_form_id_fkey" FOREIGN KEY ("form_id") REFERENCES "forms"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "form_submissions_tenant_id_idx" ON "form_submissions"("tenant_id");
CREATE INDEX IF NOT EXISTS "form_submissions_form_id_created_at_idx" ON "form_submissions"("form_id", "created_at");
CREATE INDEX IF NOT EXISTS "form_submissions_tenant_form_email_idx" ON "form_submissions"("tenant_id", "form_id", "submitted_by_email");
CREATE INDEX IF NOT EXISTS "form_submissions_record_id_idx" ON "form_submissions"("record_id");

CREATE TABLE IF NOT EXISTS "form_drafts" (
  "id" TEXT NOT NULL,
  "tenant_id" TEXT NOT NULL,
  "form_id" TEXT NOT NULL,
  "token" TEXT NOT NULL,
  "email" TEXT,
  "step_id" TEXT,
  "step_index" INTEGER,
  "data" JSONB NOT NULL DEFAULT '{}'::jsonb,
  "expires_at" TIMESTAMP(3) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "form_drafts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "form_drafts_token_key" UNIQUE ("token"),
  CONSTRAINT "form_drafts_form_id_fkey" FOREIGN KEY ("form_id") REFERENCES "forms"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "form_drafts_tenant_id_idx" ON "form_drafts"("tenant_id");
CREATE INDEX IF NOT EXISTS "form_drafts_form_id_idx" ON "form_drafts"("form_id");
CREATE INDEX IF NOT EXISTS "form_drafts_expires_at_idx" ON "form_drafts"("expires_at");

-- Tighten RLS policies (removes is_global = true bypass on forms)
ALTER TABLE "forms" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "forms" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_forms ON "forms";
CREATE POLICY tenant_isolation_forms ON "forms"
  FOR ALL USING (has_tenant_access(tenant_id));

ALTER TABLE "form_submissions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "form_submissions" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_form_submissions ON "form_submissions";
CREATE POLICY tenant_isolation_form_submissions ON "form_submissions"
  FOR ALL USING (has_tenant_access(tenant_id));

ALTER TABLE "form_drafts" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "form_drafts" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_form_drafts ON "form_drafts";
CREATE POLICY tenant_isolation_form_drafts ON "form_drafts"
  FOR ALL USING (has_tenant_access(tenant_id));
