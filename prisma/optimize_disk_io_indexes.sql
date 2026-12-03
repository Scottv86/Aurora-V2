-- Disk IO Optimization Migration (non-blocking CONCURRENTLY indexes)
-- Run outside of a transaction block (each statement executed individually).

-- 1. CRITICAL: Fix 14.5M-row sequential scans on audit_logs
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_audit_logs_tenant_resource_ts
  ON public.audit_logs (tenant_id, resource_id, "timestamp" DESC);

-- 2. Missing leading B-tree indexes on tenant_id (9 tables)
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_connector_logs_tenant_id ON public.connector_logs (tenant_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_employment_contracts_tenant_id ON public.employment_contracts (tenant_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_global_list_items_tenant_id ON public.global_list_items (tenant_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_global_lists_tenant_id ON public.global_lists (tenant_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_member_certifications_tenant_id ON public.member_certifications (tenant_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_member_education_tenant_id ON public.member_education (tenant_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_member_phone_numbers_tenant_id ON public.member_phone_numbers (tenant_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_member_skills_tenant_id ON public.member_skills (tenant_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_nexus_connectors_tenant_id ON public.nexus_connectors (tenant_id);

-- 3. Missing leading B-tree indexes on user_id (5 tables)
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_ai_usage_metrics_tenant_user ON public.ai_usage_metrics (tenant_id, user_id, "timestamp" DESC);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_antigravity_scheduled_tasks_user_id ON public.antigravity_scheduled_tasks (user_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_antigravity_sessions_user_id ON public.antigravity_sessions (user_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_chat_message_reactions_user_id ON public.chat_message_reactions (user_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_saved_views_user_id ON public.saved_views (user_id);

-- 4. Missing FK index for inbox_attachments (12,663 calls) & GIN on records.associations
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_inbox_attachments_message_id ON public.inbox_attachments (message_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_records_associations_gin ON public.records USING gin (associations jsonb_path_ops);

-- 5. Missing HNSW index on pgvector column parties.embeddings
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_parties_embeddings_hnsw
  ON public.parties USING hnsw (embeddings vector_cosine_ops);
