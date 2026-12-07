-- Harden Global Lists RLS policies and SECURITY DEFINER RPCs against cross-tenant IDOR & non-admin writes

CREATE OR REPLACE FUNCTION public.is_tenant_admin_or_superadmin(t_id text)
RETURNS boolean AS $$
BEGIN
  RETURN (
    public.is_platform_superadmin()
    OR EXISTS (
      SELECT 1 FROM public.tenant_members
      WHERE tenant_id = t_id
        AND user_id = auth.uid()::text
        AND LOWER(COALESCE(role, '')) IN ('admin', 'owner', 'superadmin', 'tenant_admin')
    )
  );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Tighten global_lists RLS: members can read, only admins/superadmins (or server tenant context) can write
DROP POLICY IF EXISTS "global_lists_tenant_isolation" ON public.global_lists;
DROP POLICY IF EXISTS "tenant_isolation_global_lists" ON public.global_lists;
DROP POLICY IF EXISTS "global_lists_read" ON public.global_lists;
DROP POLICY IF EXISTS "global_lists_write" ON public.global_lists;

CREATE POLICY "global_lists_read"
  ON public.global_lists
  FOR SELECT
  USING (
    tenant_id = current_setting('app.current_tenant_id', true)
    OR public.is_platform_member(tenant_id)
  );

CREATE POLICY "global_lists_write"
  ON public.global_lists
  FOR ALL
  USING (
    tenant_id = current_setting('app.current_tenant_id', true)
    OR public.is_tenant_admin_or_superadmin(tenant_id)
  )
  WITH CHECK (
    tenant_id = current_setting('app.current_tenant_id', true)
    OR public.is_tenant_admin_or_superadmin(tenant_id)
  );

-- Tighten global_list_items RLS
DROP POLICY IF EXISTS "global_list_items_tenant_isolation" ON public.global_list_items;
DROP POLICY IF EXISTS "tenant_isolation_global_list_items" ON public.global_list_items;
DROP POLICY IF EXISTS "global_list_items_read" ON public.global_list_items;
DROP POLICY IF EXISTS "global_list_items_write" ON public.global_list_items;

CREATE POLICY "global_list_items_read"
  ON public.global_list_items
  FOR SELECT
  USING (
    tenant_id = current_setting('app.current_tenant_id', true)
    OR public.is_platform_member(tenant_id)
  );

CREATE POLICY "global_list_items_write"
  ON public.global_list_items
  FOR ALL
  USING (
    tenant_id = current_setting('app.current_tenant_id', true)
    OR public.is_tenant_admin_or_superadmin(tenant_id)
  )
  WITH CHECK (
    tenant_id = current_setting('app.current_tenant_id', true)
    OR public.is_tenant_admin_or_superadmin(tenant_id)
  );

-- Fix cross-tenant IDOR in edit_global_list_item (strictly enforce tenant_id + list_id on UPDATE & SELECT)
CREATE OR REPLACE FUNCTION public.edit_global_list_item(
  p_item_id UUID,
  p_list_id UUID,
  p_tenant_id TEXT,
  p_data JSONB,
  p_sort_order INT DEFAULT NULL
) RETURNS UUID AS $$
DECLARE
  v_new_id UUID;
  v_old_sort_order INT;
BEGIN
  IF NOT (p_tenant_id = current_setting('app.current_tenant_id', true) OR public.is_tenant_admin_or_superadmin(p_tenant_id)) THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  IF p_sort_order IS NULL THEN
    SELECT sort_order INTO v_old_sort_order
    FROM public.global_list_items
    WHERE id = p_item_id AND list_id = p_list_id AND tenant_id = p_tenant_id;
  ELSE
    v_old_sort_order := p_sort_order;
  END IF;

  IF v_old_sort_order IS NULL THEN
    RAISE EXCEPTION 'List item not found in tenant';
  END IF;

  UPDATE public.global_list_items
  SET is_active = false, valid_to = now()
  WHERE id = p_item_id AND list_id = p_list_id AND tenant_id = p_tenant_id AND is_active = true;

  INSERT INTO public.global_list_items (list_id, tenant_id, data, sort_order)
  VALUES (p_list_id, p_tenant_id, p_data, v_old_sort_order)
  RETURNING id INTO v_new_id;

  RETURN v_new_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Fix cross-tenant IDOR in retire_global_list_item (strictly enforce tenant_id on UPDATE)
CREATE OR REPLACE FUNCTION public.retire_global_list_item(
  p_item_id UUID,
  p_tenant_id TEXT
) RETURNS VOID AS $$
BEGIN
  IF NOT (p_tenant_id = current_setting('app.current_tenant_id', true) OR public.is_tenant_admin_or_superadmin(p_tenant_id)) THEN
    RAISE EXCEPTION 'Unauthorized';
  END IF;

  UPDATE public.global_list_items
  SET is_active = false, valid_to = now()
  WHERE id = p_item_id AND tenant_id = p_tenant_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
