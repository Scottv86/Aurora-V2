-- Queues Studio Enterprise Upgrade Migration
-- 1. Create dedicated tenant-isolated "work_queues" table with SLA, routing, governance, and version snapshots
CREATE TABLE IF NOT EXISTS "work_queues" (
  "id" TEXT NOT NULL,
  "tenant_id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "description" TEXT,
  "icon_name" TEXT NOT NULL DEFAULT 'ListOrdered',
  "is_global" BOOLEAN NOT NULL DEFAULT true,
  "is_unified_queue" BOOLEAN NOT NULL DEFAULT false,
  "module_id" TEXT,
  "module_name" TEXT,
  "module_ids" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "queue_config" JSONB NOT NULL DEFAULT '{}'::jsonb,
  "routing_strategy" TEXT NOT NULL DEFAULT 'MANUAL',
  "assigned_team_ids" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "allowed_role_ids" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "include_routed_records" BOOLEAN NOT NULL DEFAULT true,
  "last_assigned_index" INTEGER NOT NULL DEFAULT 0,
  "version" INTEGER NOT NULL DEFAULT 1,
  "versions" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "status" TEXT NOT NULL DEFAULT 'PUBLISHED',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "work_queues_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "work_queues_tenant_id_slug_key" ON "work_queues"("tenant_id", "slug");
CREATE INDEX IF NOT EXISTS "work_queues_tenant_id_idx" ON "work_queues"("tenant_id");
CREATE INDEX IF NOT EXISTS "work_queues_tenant_id_status_idx" ON "work_queues"("tenant_id", "status");

-- 2. Harden RLS on "work_queues" enforcing tenant boundaries on both reads and writes
ALTER TABLE "work_queues" ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_work_queues ON "work_queues";
CREATE POLICY tenant_isolation_work_queues ON "work_queues"
  FOR ALL
  USING (has_tenant_access(tenant_id))
  WITH CHECK (has_tenant_access(tenant_id));
