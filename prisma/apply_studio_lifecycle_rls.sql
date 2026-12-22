-- =========================================================================
-- Aurora Studio Lifecycle — Row Level Security (RLS) & Privileges
-- Enables & forces RLS on Studio Lifecycle tables:
--   - studio_artifact_versions
--   - studio_deployments
-- =========================================================================

-- 1. ENABLE & FORCE RLS
ALTER TABLE "studio_artifact_versions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "studio_artifact_versions" FORCE ROW LEVEL SECURITY;

ALTER TABLE "studio_deployments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "studio_deployments" FORCE ROW LEVEL SECURITY;

-- 2. DROP EXISTING POLICIES FOR IDEMPOTENCY
DROP POLICY IF EXISTS tenant_isolation_studio_artifact_versions ON "studio_artifact_versions";
DROP POLICY IF EXISTS service_role_studio_artifact_versions ON "studio_artifact_versions";

DROP POLICY IF EXISTS tenant_isolation_studio_deployments ON "studio_deployments";
DROP POLICY IF EXISTS service_role_studio_deployments ON "studio_deployments";

-- 3. CREATE TENANT ISOLATION & SERVICE ROLE POLICIES
CREATE POLICY tenant_isolation_studio_artifact_versions ON "studio_artifact_versions"
    AS PERMISSIVE FOR ALL
    USING (has_tenant_access(tenant_id))
    WITH CHECK (has_tenant_access(tenant_id));

CREATE POLICY service_role_studio_artifact_versions ON "studio_artifact_versions"
    AS PERMISSIVE FOR ALL
    USING (current_user = 'postgres' OR current_setting('request.jwt.claim.role', true) = 'service_role')
    WITH CHECK (current_user = 'postgres' OR current_setting('request.jwt.claim.role', true) = 'service_role');

CREATE POLICY tenant_isolation_studio_deployments ON "studio_deployments"
    AS PERMISSIVE FOR ALL
    USING (has_tenant_access(tenant_id))
    WITH CHECK (has_tenant_access(tenant_id));

CREATE POLICY service_role_studio_deployments ON "studio_deployments"
    AS PERMISSIVE FOR ALL
    USING (current_user = 'postgres' OR current_setting('request.jwt.claim.role', true) = 'service_role')
    WITH CHECK (current_user = 'postgres' OR current_setting('request.jwt.claim.role', true) = 'service_role');
