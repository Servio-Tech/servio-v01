-- Scheduled, branch-scoped menu promotions. Public reads expose only active
-- price/name fields; manager writes are validated and saved atomically.
CREATE TABLE IF NOT EXISTS public.menu_promotions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  branch_id uuid NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 80),
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at)
);

CREATE TABLE IF NOT EXISTS public.menu_promotion_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  promotion_id uuid NOT NULL REFERENCES public.menu_promotions(id) ON DELETE CASCADE,
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  branch_id uuid NOT NULL REFERENCES public.branches(id) ON DELETE CASCADE,
  menu_item_id uuid NOT NULL REFERENCES public.menu_items(id) ON DELETE CASCADE,
  original_price numeric NOT NULL CHECK (original_price >= 0),
  sale_price numeric NOT NULL CHECK (sale_price >= 0 AND sale_price < original_price),
  UNIQUE (promotion_id, menu_item_id)
);

CREATE INDEX IF NOT EXISTS menu_promotions_branch_schedule_idx
  ON public.menu_promotions (tenant_id, branch_id, enabled, starts_at, ends_at);
CREATE INDEX IF NOT EXISTS menu_promotion_items_item_idx
  ON public.menu_promotion_items (menu_item_id, promotion_id);

ALTER TABLE public.menu_promotions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menu_promotion_items ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.menu_promotions TO authenticated;
GRANT SELECT ON public.menu_promotion_items TO authenticated;

DROP POLICY IF EXISTS menu_promotions_tenant_select ON public.menu_promotions;
CREATE POLICY menu_promotions_tenant_select ON public.menu_promotions
  FOR SELECT TO authenticated USING (public.tenant_match(tenant_id));
DROP POLICY IF EXISTS menu_promotions_admin_insert ON public.menu_promotions;
CREATE POLICY menu_promotions_admin_insert ON public.menu_promotions
  FOR INSERT TO authenticated WITH CHECK (
    public.tenant_match(tenant_id) AND public.is_current_tenant_admin()
    AND EXISTS (SELECT 1 FROM public.branches b WHERE b.id=menu_promotions.branch_id AND b.tenant_id=menu_promotions.tenant_id)
  );
DROP POLICY IF EXISTS menu_promotions_admin_update ON public.menu_promotions;
CREATE POLICY menu_promotions_admin_update ON public.menu_promotions
  FOR UPDATE TO authenticated USING (public.tenant_match(tenant_id) AND public.is_current_tenant_admin())
  WITH CHECK (
    public.tenant_match(tenant_id) AND public.is_current_tenant_admin()
    AND EXISTS (SELECT 1 FROM public.branches b WHERE b.id=menu_promotions.branch_id AND b.tenant_id=menu_promotions.tenant_id)
  );
DROP POLICY IF EXISTS menu_promotions_admin_delete ON public.menu_promotions;
CREATE POLICY menu_promotions_admin_delete ON public.menu_promotions
  FOR DELETE TO authenticated USING (public.tenant_match(tenant_id) AND public.is_current_tenant_admin());

DROP POLICY IF EXISTS menu_promotion_items_tenant_select ON public.menu_promotion_items;
CREATE POLICY menu_promotion_items_tenant_select ON public.menu_promotion_items
  FOR SELECT TO authenticated USING (public.tenant_match(tenant_id));

CREATE OR REPLACE FUNCTION public.save_menu_promotion(
  p_promotion_id uuid,
  p_branch_id uuid,
  p_name text,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_enabled boolean,
  p_items jsonb
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_tenant_id uuid;
  v_id uuid;
  v_item jsonb;
  v_menu_item public.menu_items%ROWTYPE;
  v_count integer := 0;
BEGIN
  v_tenant_id := public.current_tenant_id();
  IF auth.uid() IS NULL OR NOT public.is_current_tenant_admin() OR v_tenant_id IS NULL THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  IF length(btrim(COALESCE(p_name, ''))) NOT BETWEEN 1 AND 80
     OR p_starts_at IS NULL OR p_ends_at IS NULL OR p_ends_at <= p_starts_at
     OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Invalid promotion';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.branches b WHERE b.id=p_branch_id AND b.tenant_id=v_tenant_id AND b.is_active) THEN
    RAISE EXCEPTION 'Branch not found';
  END IF;

  IF p_promotion_id IS NULL THEN
    INSERT INTO public.menu_promotions(tenant_id,branch_id,name,starts_at,ends_at,enabled)
    VALUES(v_tenant_id,p_branch_id,btrim(p_name),p_starts_at,p_ends_at,COALESCE(p_enabled,true))
    RETURNING id INTO v_id;
  ELSE
    UPDATE public.menu_promotions SET name=btrim(p_name), starts_at=p_starts_at,
      ends_at=p_ends_at, enabled=COALESCE(p_enabled,true)
    WHERE id=p_promotion_id AND tenant_id=v_tenant_id AND branch_id=p_branch_id
    RETURNING id INTO v_id;
    IF v_id IS NULL THEN RAISE EXCEPTION 'Promotion not found'; END IF;
    DELETE FROM public.menu_promotion_items WHERE promotion_id=v_id AND tenant_id=v_tenant_id;
  END IF;

  FOR v_item IN SELECT value FROM jsonb_array_elements(p_items) LOOP
    SELECT * INTO v_menu_item FROM public.menu_items
    WHERE id=(v_item->>'menu_item_id')::uuid AND tenant_id=v_tenant_id AND branch_id=p_branch_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Menu item not found in this branch'; END IF;
    IF EXISTS (SELECT 1 FROM public.menu_promotion_items mpi WHERE mpi.promotion_id=v_id AND mpi.menu_item_id=v_menu_item.id) THEN
      RAISE EXCEPTION 'Duplicate menu item';
    END IF;
    IF (v_item->>'sale_price') IS NULL OR (v_item->>'sale_price')::numeric < 0
       OR (v_item->>'sale_price')::numeric >= COALESCE(v_menu_item.price,0) THEN
      RAISE EXCEPTION 'Sale price must be lower than the current menu price';
    END IF;
    INSERT INTO public.menu_promotion_items(promotion_id,tenant_id,branch_id,menu_item_id,original_price,sale_price)
    VALUES(v_id,v_tenant_id,p_branch_id,v_menu_item.id,COALESCE(v_menu_item.price,0),(v_item->>'sale_price')::numeric);
    v_count := v_count + 1;
  END LOOP;
  IF v_count=0 THEN RAISE EXCEPTION 'Select at least one menu item'; END IF;
  RETURN v_id;
END;
$$;
REVOKE ALL ON FUNCTION public.save_menu_promotion(uuid,uuid,text,timestamptz,timestamptz,boolean,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_menu_promotion(uuid,uuid,text,timestamptz,timestamptz,boolean,jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_public_menu_promotions(p_slug text, p_branch_slug text)
RETURNS SETOF jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT pg_catalog.jsonb_build_object(
    'menu_item_id', mi.menu_item_id,
    'promotion_name', mp.name,
    'original_price', mi.original_price,
    'sale_price', mi.sale_price
  )
  FROM public.menu_promotion_items mi
  JOIN public.menu_promotions mp ON mp.id=mi.promotion_id
    AND mp.tenant_id=mi.tenant_id AND mp.branch_id=mi.branch_id
  JOIN public.menu_items item ON item.id=mi.menu_item_id
    AND item.tenant_id=mi.tenant_id AND item.branch_id=mi.branch_id AND item.available IS TRUE
  WHERE mp.branch_id=public.resolve_branch_id(p_slug,p_branch_slug)
    AND mp.enabled IS TRUE AND mp.starts_at <= now() AND mp.ends_at > now()
  ORDER BY mp.starts_at DESC, mp.created_at DESC;
$$;
REVOKE ALL ON FUNCTION public.get_public_menu_promotions(text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_menu_promotions(text,text) TO anon, authenticated;
