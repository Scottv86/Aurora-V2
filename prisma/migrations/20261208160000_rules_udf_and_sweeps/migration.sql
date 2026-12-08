-- Rules Studio V3: Callable Functions (UDFs) & Scheduled Compliance Sweeps
ALTER TABLE "public"."validation_rulesets"
  ADD COLUMN IF NOT EXISTS "rule_type" TEXT NOT NULL DEFAULT 'VALIDATION',
  ADD COLUMN IF NOT EXISTS "slug" TEXT,
  ADD COLUMN IF NOT EXISTS "sweep_schedule" TEXT NOT NULL DEFAULT 'off';

CREATE UNIQUE INDEX IF NOT EXISTS "validation_rulesets_tenant_id_slug_key"
  ON "public"."validation_rulesets" ("tenant_id", "slug")
  WHERE "slug" IS NOT NULL;

CREATE INDEX IF NOT EXISTS "validation_rulesets_tenant_id_rule_type_idx"
  ON "public"."validation_rulesets" ("tenant_id", "rule_type");
