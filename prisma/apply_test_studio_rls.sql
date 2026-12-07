-- =========================================================================
-- Aurora Test Studio & QA Hub — Row Level Security (RLS) & Privileges
-- Enables & forces RLS on all 6 Test Studio tables:
--   - test_auth_profiles
--   - test_suites
--   - test_cases
--   - test_runs
--   - test_step_results
--   - test_recordings
-- =========================================================================

-- 1. ENABLE & FORCE RLS ON ALL 6 TEST STUDIO TABLES
ALTER TABLE "test_auth_profiles" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "test_auth_profiles" FORCE ROW LEVEL SECURITY;

ALTER TABLE "test_suites" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "test_suites" FORCE ROW LEVEL SECURITY;

ALTER TABLE "test_cases" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "test_cases" FORCE ROW LEVEL SECURITY;

ALTER TABLE "test_runs" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "test_runs" FORCE ROW LEVEL SECURITY;

ALTER TABLE "test_step_results" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "test_step_results" FORCE ROW LEVEL SECURITY;

ALTER TABLE "test_recordings" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "test_recordings" FORCE ROW LEVEL SECURITY;

-- 2. DROP EXISTING POLICIES FOR IDEMPOTENCY
DROP POLICY IF EXISTS tenant_isolation_test_auth_profiles ON "test_auth_profiles";
DROP POLICY IF EXISTS service_role_test_auth_profiles ON "test_auth_profiles";

DROP POLICY IF EXISTS tenant_isolation_test_suites ON "test_suites";
DROP POLICY IF EXISTS service_role_test_suites ON "test_suites";

DROP POLICY IF EXISTS tenant_isolation_test_cases ON "test_cases";
DROP POLICY IF EXISTS service_role_test_cases ON "test_cases";

DROP POLICY IF EXISTS tenant_isolation_test_runs ON "test_runs";
DROP POLICY IF EXISTS service_role_test_runs ON "test_runs";

DROP POLICY IF EXISTS tenant_isolation_test_step_results ON "test_step_results";
DROP POLICY IF EXISTS service_role_test_step_results ON "test_step_results";

DROP POLICY IF EXISTS tenant_isolation_test_recordings ON "test_recordings";
DROP POLICY IF EXISTS service_role_test_recordings ON "test_recordings";

-- 3. CREATE TENANT ISOLATION & SERVICE ROLE POLICIES
CREATE POLICY tenant_isolation_test_auth_profiles ON "test_auth_profiles"
    AS PERMISSIVE FOR ALL
    USING (has_tenant_access(tenant_id))
    WITH CHECK (has_tenant_access(tenant_id));

CREATE POLICY service_role_test_auth_profiles ON "test_auth_profiles"
    AS PERMISSIVE FOR ALL
    USING (current_user = 'postgres' OR current_setting('request.jwt.claim.role', true) = 'service_role')
    WITH CHECK (current_user = 'postgres' OR current_setting('request.jwt.claim.role', true) = 'service_role');

CREATE POLICY tenant_isolation_test_suites ON "test_suites"
    AS PERMISSIVE FOR ALL
    USING (has_tenant_access(tenant_id))
    WITH CHECK (has_tenant_access(tenant_id));

CREATE POLICY service_role_test_suites ON "test_suites"
    AS PERMISSIVE FOR ALL
    USING (current_user = 'postgres' OR current_setting('request.jwt.claim.role', true) = 'service_role')
    WITH CHECK (current_user = 'postgres' OR current_setting('request.jwt.claim.role', true) = 'service_role');

CREATE POLICY tenant_isolation_test_cases ON "test_cases"
    AS PERMISSIVE FOR ALL
    USING (has_tenant_access(tenant_id))
    WITH CHECK (has_tenant_access(tenant_id));

CREATE POLICY service_role_test_cases ON "test_cases"
    AS PERMISSIVE FOR ALL
    USING (current_user = 'postgres' OR current_setting('request.jwt.claim.role', true) = 'service_role')
    WITH CHECK (current_user = 'postgres' OR current_setting('request.jwt.claim.role', true) = 'service_role');

CREATE POLICY tenant_isolation_test_runs ON "test_runs"
    AS PERMISSIVE FOR ALL
    USING (has_tenant_access(tenant_id))
    WITH CHECK (has_tenant_access(tenant_id));

CREATE POLICY service_role_test_runs ON "test_runs"
    AS PERMISSIVE FOR ALL
    USING (current_user = 'postgres' OR current_setting('request.jwt.claim.role', true) = 'service_role')
    WITH CHECK (current_user = 'postgres' OR current_setting('request.jwt.claim.role', true) = 'service_role');

CREATE POLICY tenant_isolation_test_step_results ON "test_step_results"
    AS PERMISSIVE FOR ALL
    USING (has_tenant_access(tenant_id))
    WITH CHECK (has_tenant_access(tenant_id));

CREATE POLICY service_role_test_step_results ON "test_step_results"
    AS PERMISSIVE FOR ALL
    USING (current_user = 'postgres' OR current_setting('request.jwt.claim.role', true) = 'service_role')
    WITH CHECK (current_user = 'postgres' OR current_setting('request.jwt.claim.role', true) = 'service_role');

CREATE POLICY tenant_isolation_test_recordings ON "test_recordings"
    AS PERMISSIVE FOR ALL
    USING (has_tenant_access(tenant_id))
    WITH CHECK (has_tenant_access(tenant_id));

CREATE POLICY service_role_test_recordings ON "test_recordings"
    AS PERMISSIVE FOR ALL
    USING (current_user = 'postgres' OR current_setting('request.jwt.claim.role', true) = 'service_role')
    WITH CHECK (current_user = 'postgres' OR current_setting('request.jwt.claim.role', true) = 'service_role');

-- 4. REVOKE ANON ACCESS & GRANT SERVICE_ROLE / AUTHENTICATED
REVOKE ALL ON "test_auth_profiles", "test_suites", "test_cases", "test_runs", "test_step_results", "test_recordings" FROM anon;

GRANT ALL ON "test_auth_profiles", "test_suites", "test_cases", "test_runs", "test_step_results", "test_recordings" TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON "test_auth_profiles", "test_suites", "test_cases", "test_runs", "test_step_results", "test_recordings" TO authenticated;
