-- =========================================================================
-- Fix Supabase Security Advisories:
-- 1. rls_disabled on kpi_definitions: Enable & force strict tenant RLS
--    (NOTE: is_global means workspace-wide within a tenant, NEVER cross-tenant)
-- 2. function_search_path_mutable on update_updated_at_column
-- =========================================================================

ALTER TABLE "kpi_definitions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "kpi_definitions" FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation_kpi_definitions ON "kpi_definitions";
DROP POLICY IF EXISTS kpi_definitions_read ON "kpi_definitions";
DROP POLICY IF EXISTS kpi_definitions_write ON "kpi_definitions";

CREATE POLICY kpi_definitions_read
  ON "kpi_definitions"
  FOR SELECT
  USING (
    tenant_id = current_setting('app.current_tenant_id', true)
    OR public.is_platform_member(tenant_id)
  );

CREATE POLICY kpi_definitions_write
  ON "kpi_definitions"
  FOR ALL
  USING (
    tenant_id = current_setting('app.current_tenant_id', true)
    OR public.is_tenant_admin_or_superadmin(tenant_id)
  )
  WITH CHECK (
    tenant_id = current_setting('app.current_tenant_id', true)
    OR public.is_tenant_admin_or_superadmin(tenant_id)
  );

GRANT ALL ON "kpi_definitions" TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON "kpi_definitions" TO authenticated;

ALTER FUNCTION public.update_updated_at_column() SET search_path = public, pg_temp;
