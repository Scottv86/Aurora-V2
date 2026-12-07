-- Lists Studio Phase 2: Effective Dating, Row Lineage, Audit Trail & 2-Tier System Governance

ALTER TABLE public.global_lists
  ADD COLUMN IF NOT EXISTS config JSONB DEFAULT '{}'::jsonb;

ALTER TABLE public.global_list_items
  ADD COLUMN IF NOT EXISTS lineage_id UUID,
  ADD COLUMN IF NOT EXISTS is_system_row BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS changed_by TEXT,
  ADD COLUMN IF NOT EXISTS change_note TEXT;

-- Backfill lineage_id so every existing row starts its own stable lineage
UPDATE public.global_list_items
SET lineage_id = id
WHERE lineage_id IS NULL;

-- Backfill is_system_row = true for existing seeded rows on system lists
UPDATE public.global_list_items gli
SET is_system_row = true
FROM public.global_lists gl
WHERE gli.list_id = gl.id
  AND gl.is_system = true
  AND gli.is_system_row = false;

-- Index for fast per-row version timeline & point-in-time lookups
CREATE INDEX IF NOT EXISTS idx_global_list_items_lineage
  ON public.global_list_items (list_id, tenant_id, lineage_id, valid_from DESC);

CREATE INDEX IF NOT EXISTS idx_global_list_items_effective_window
  ON public.global_list_items (list_id, tenant_id, is_active, valid_from, valid_to);
