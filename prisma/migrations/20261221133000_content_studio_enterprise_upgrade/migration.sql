-- Content Studio Enterprise Upgrade Migration
-- 1. Add structured columns to document_templates (type, blocks, metadata, font_family, brand_kit_id, slug, folder, tags)
ALTER TABLE "document_templates"
  ADD COLUMN IF NOT EXISTS "type" TEXT NOT NULL DEFAULT 'letter',
  ADD COLUMN IF NOT EXISTS "brand_kit_id" TEXT,
  ADD COLUMN IF NOT EXISTS "slug" TEXT,
  ADD COLUMN IF NOT EXISTS "folder" TEXT,
  ADD COLUMN IF NOT EXISTS "tags" JSONB,
  ADD COLUMN IF NOT EXISTS "font_family" TEXT,
  ADD COLUMN IF NOT EXISTS "blocks" JSONB,
  ADD COLUMN IF NOT EXISTS "metadata" JSONB;

-- 2. Backfill legacy JSON-packed description payloads into dedicated columns
UPDATE "document_templates"
SET
  "type" = COALESCE(NULLIF(("description"::jsonb)->>'type', ''), "type", 'letter'),
  "metadata" = COALESCE("metadata", ("description"::jsonb)->'metadata'),
  "description" = COALESCE(("description"::jsonb)->>'text', '')
WHERE "description" IS NOT NULL
  AND "description" LIKE '{%'
  AND "description" ~ '^\s*\{.*\}\s*$';

-- 3. Add composite indexes for tenant-scoped queries
CREATE INDEX IF NOT EXISTS "DocumentTemplate_tenantId_moduleId_idx" ON "document_templates"("tenant_id", "module_id");
CREATE INDEX IF NOT EXISTS "DocumentTemplate_tenantId_status_idx" ON "document_templates"("tenant_id", "status");
CREATE INDEX IF NOT EXISTS "DocumentTemplate_tenantId_updatedAt_idx" ON "document_templates"("tenant_id", "updated_at" DESC);

CREATE INDEX IF NOT EXISTS "GeneratedDocument_tenantId_recordId_idx" ON "generated_documents"("tenant_id", "record_id");
CREATE INDEX IF NOT EXISTS "GeneratedDocument_tenantId_templateId_idx" ON "generated_documents"("tenant_id", "template_id");

-- 4. Harden RLS on document_templates and generated_documents with canonical has_tenant_access() + WITH CHECK
ALTER TABLE "document_templates" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "document_templates" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS template_isolation ON "document_templates";
DROP POLICY IF EXISTS tenant_isolation_document_templates ON "document_templates";
CREATE POLICY tenant_isolation_document_templates ON "document_templates"
  FOR ALL
  USING (has_tenant_access(tenant_id))
  WITH CHECK (has_tenant_access(tenant_id));

ALTER TABLE "generated_documents" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "generated_documents" FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS document_isolation ON "generated_documents";
DROP POLICY IF EXISTS tenant_isolation_generated_documents ON "generated_documents";
CREATE POLICY tenant_isolation_generated_documents ON "generated_documents"
  FOR ALL
  USING (has_tenant_access(tenant_id))
  WITH CHECK (has_tenant_access(tenant_id));
