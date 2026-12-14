-- Workflow Studio Enterprise Upgrade Migration
-- 1. Add versioning & webhook secret columns to "workflows"
ALTER TABLE "workflows"
  ADD COLUMN IF NOT EXISTS "versions" JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS "webhook_secret" TEXT;

-- 2. Create "workflow_runs" table for real execution history & HITL control
CREATE TABLE IF NOT EXISTS "workflow_runs" (
  "id" TEXT NOT NULL,
  "workflow_id" TEXT NOT NULL,
  "tenant_id" TEXT NOT NULL,
  "workflow_version" INTEGER NOT NULL DEFAULT 1,
  "record_id" TEXT,
  "module_id" TEXT,
  "status" TEXT NOT NULL DEFAULT 'RUNNING',
  "trigger_source" TEXT NOT NULL DEFAULT 'MANUAL',
  "current_node_id" TEXT,
  "active_node_ids" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "input_data" JSONB NOT NULL DEFAULT '{}'::jsonb,
  "step_logs" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "step_outputs" JSONB NOT NULL DEFAULT '{}'::jsonb,
  "error_message" TEXT,
  "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completed_at" TIMESTAMP(3),
  "sla_deadline" TIMESTAMP(3),
  CONSTRAINT "workflow_runs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "workflow_runs_workflow_id_fkey" FOREIGN KEY ("workflow_id") REFERENCES "workflows"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "workflow_runs_workflow_id_idx" ON "workflow_runs"("workflow_id");
CREATE INDEX IF NOT EXISTS "workflow_runs_tenant_id_idx" ON "workflow_runs"("tenant_id");
CREATE INDEX IF NOT EXISTS "workflow_runs_record_id_idx" ON "workflow_runs"("record_id");
CREATE INDEX IF NOT EXISTS "workflow_runs_status_idx" ON "workflow_runs"("status");

-- 3. Create "tenant_api_keys" table for scoped Developer API Keys
CREATE TABLE IF NOT EXISTS "tenant_api_keys" (
  "id" TEXT NOT NULL,
  "tenant_id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "key_prefix" TEXT NOT NULL,
  "key_hash" TEXT NOT NULL,
  "scopes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "created_by" TEXT,
  "last_used_at" TIMESTAMP(3),
  "expires_at" TIMESTAMP(3),
  "revoked_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "tenant_api_keys_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "tenant_api_keys_key_hash_key" ON "tenant_api_keys"("key_hash");
CREATE INDEX IF NOT EXISTS "tenant_api_keys_tenant_id_idx" ON "tenant_api_keys"("tenant_id");

-- 4. Harden RLS on "workflows", "workflow_runs", and "tenant_api_keys"
ALTER TABLE "workflows" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_workflows ON "workflows";
CREATE POLICY tenant_isolation_workflows ON "workflows"
  FOR ALL USING (has_tenant_access(tenant_id));

ALTER TABLE "workflow_runs" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_workflow_runs ON "workflow_runs";
CREATE POLICY tenant_isolation_workflow_runs ON "workflow_runs"
  FOR ALL USING (has_tenant_access(tenant_id));

ALTER TABLE "tenant_api_keys" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_tenant_api_keys ON "tenant_api_keys";
CREATE POLICY tenant_isolation_tenant_api_keys ON "tenant_api_keys"
  FOR ALL USING (has_tenant_access(tenant_id));

GRANT ALL ON "workflow_runs", "tenant_api_keys" TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON "workflow_runs", "tenant_api_keys" TO authenticated;
