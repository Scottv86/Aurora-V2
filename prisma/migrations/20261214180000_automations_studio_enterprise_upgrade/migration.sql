-- Automations Studio Enterprise Upgrade Migration
-- 1. Add version snapshots to "automations" and automation_id foreign ref to "quarantine_records"
ALTER TABLE "automations"
  ADD COLUMN IF NOT EXISTS "versions" JSONB NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE "quarantine_records"
  ADD COLUMN IF NOT EXISTS "automation_id" TEXT;

CREATE INDEX IF NOT EXISTS "quarantine_records_automation_id_idx" ON "quarantine_records"("automation_id");

-- 2. Harden RLS on "automations", "automation_runs", and "quarantine_records"
-- (Explicit USING + WITH CHECK clauses enforcing tenant boundaries)
ALTER TABLE "automations" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_automations ON "automations";
CREATE POLICY tenant_isolation_automations ON "automations"
  FOR ALL
  USING (has_tenant_access(tenant_id))
  WITH CHECK (has_tenant_access(tenant_id));

ALTER TABLE "automation_runs" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_automation_runs ON "automation_runs";
CREATE POLICY tenant_isolation_automation_runs ON "automation_runs"
  FOR ALL
  USING (has_tenant_access(tenant_id))
  WITH CHECK (has_tenant_access(tenant_id));

ALTER TABLE "quarantine_records" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_quarantine_records ON "quarantine_records";
CREATE POLICY tenant_isolation_quarantine_records ON "quarantine_records"
  FOR ALL
  USING (has_tenant_access(tenant_id))
  WITH CHECK (has_tenant_access(tenant_id));
