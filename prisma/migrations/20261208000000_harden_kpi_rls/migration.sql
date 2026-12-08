-- =========================================================================
-- Harden kpi_definitions RLS: remove cross-tenant `is_global = true` leak
-- and restrict writes to tenant admins / superadmins / server tenant context.
-- =========================================================================

ALTER TABLE public.kpi_definitions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.kpi_definitions FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_kpi_definitions ON public.kpi_definitions;
DROP POLICY IF EXISTS kpi_definitions_read ON public.kpi_definitions;
DROP POLICY IF EXISTS kpi_definitions_write ON public.kpi_definitions;

-- Any authenticated member of the tenant (or server scoped context) may read metrics
CREATE POLICY kpi_definitions_read
  ON public.kpi_definitions
  FOR SELECT
  USING (
    tenant_id = current_setting('app.current_tenant_id', true)
    OR public.is_platform_member(tenant_id)
  );

-- Only tenant admins, superadmins, or server tenant context may create/update/delete metrics
CREATE POLICY kpi_definitions_write
  ON public.kpi_definitions
  FOR ALL
  USING (
    tenant_id = current_setting('app.current_tenant_id', true)
    OR public.is_tenant_admin_or_superadmin(tenant_id)
  )
  WITH CHECK (
    tenant_id = current_setting('app.current_tenant_id', true)
    OR public.is_tenant_admin_or_superadmin(tenant_id)
  );

GRANT ALL ON public.kpi_definitions TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.kpi_definitions TO authenticated;
