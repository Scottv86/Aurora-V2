-- =========================================================================
-- Harden validation_rulesets RLS & add enterprise rule governance columns
-- (status, priority, stop_on_first_error, effective dating, version history,
-- and execution telemetry).
-- =========================================================================

ALTER TABLE public.validation_rulesets
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'ACTIVE',
  ADD COLUMN IF NOT EXISTS priority INTEGER NOT NULL DEFAULT 100,
  ADD COLUMN IF NOT EXISTS stop_on_first_error BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS effective_from TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS effective_to TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS versions JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS execution_stats JSONB NOT NULL DEFAULT '{}'::jsonb;

CREATE INDEX IF NOT EXISTS idx_validation_rulesets_tenant_status_priority
  ON public.validation_rulesets (tenant_id, status, priority ASC);

-- Harden Row Level Security
ALTER TABLE public.validation_rulesets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.validation_rulesets FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_validation_rulesets ON public.validation_rulesets;
DROP POLICY IF EXISTS validation_rulesets_read ON public.validation_rulesets;
DROP POLICY IF EXISTS validation_rulesets_write ON public.validation_rulesets;

-- Any authenticated member of the tenant (or server scoped context) may read rulesets
CREATE POLICY validation_rulesets_read
  ON public.validation_rulesets
  FOR SELECT
  USING (
    tenant_id = current_setting('app.current_tenant_id', true)
    OR public.is_platform_member(tenant_id)
  );

-- Only tenant admins, superadmins, or server tenant context may create/update/delete rulesets
CREATE POLICY validation_rulesets_write
  ON public.validation_rulesets
  FOR ALL
  USING (
    tenant_id = current_setting('app.current_tenant_id', true)
    OR public.is_tenant_admin_or_superadmin(tenant_id)
  )
  WITH CHECK (
    tenant_id = current_setting('app.current_tenant_id', true)
    OR public.is_tenant_admin_or_superadmin(tenant_id)
  );

GRANT ALL ON public.validation_rulesets TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.validation_rulesets TO authenticated;
