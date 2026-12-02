-- Store a promotion-wide percentage or fixed-amount discount and derive item prices server-side.
ALTER TABLE public.menu_promotions
  ADD COLUMN IF NOT EXISTS discount_type text NOT NULL DEFAULT 'percentage',
  ADD COLUMN IF NOT EXISTS discount_value numeric(12,2) NOT NULL DEFAULT 10.00;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'menu_promotions_discount_type_check'
      AND conrelid = 'public.menu_promotions'::regclass
  ) THEN
    ALTER TABLE public.menu_promotions
      ADD CONSTRAINT menu_promotions_discount_type_check
      CHECK (discount_type IN ('percentage', 'fixed'));
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'menu_promotions_discount_value_check'
      AND conrelid = 'public.menu_promotions'::regclass
  ) THEN
    ALTER TABLE public.menu_promotions
      ADD CONSTRAINT menu_promotions_discount_value_check
      CHECK (discount_value > 0 AND (discount_type <> 'percentage' OR discount_value <= 100));
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.save_menu_promotion(
  p_promotion_id uuid,
  p_branch_id uuid,
  p_name text,
  p_starts_at timestamptz,
  p_ends_at timestamptz,
  p_enabled boolean,
  p_items jsonb,
  p_discount_type text,
  p_discount_value numeric
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_tenant_id uuid;
  v_id uuid;
  v_item jsonb;
  v_menu_item public.menu_items%ROWTYPE;
  v_sale_price numeric;
  v_count integer := 0;
BEGIN
  v_tenant_id := public.current_tenant_id();
  IF auth.uid() IS NULL OR NOT public.is_current_tenant_admin() OR v_tenant_id IS NULL THEN
    RAISE EXCEPTION 'Not authorized';
  END IF;
  IF length(btrim(COALESCE(p_name, ''))) NOT BETWEEN 1 AND 80
     OR p_starts_at IS NULL OR p_ends_at IS NULL OR p_ends_at <= p_starts_at
     OR p_discount_type NOT IN ('percentage', 'fixed')
     OR p_discount_value IS NULL OR p_discount_value <= 0
     OR (p_discount_type = 'percentage' AND p_discount_value > 100) THEN
    RAISE EXCEPTION 'Invalid promotion';
  END IF;
  IF jsonb_typeof(p_items) IS DISTINCT FROM 'array' THEN
    RAISE EXCEPTION 'Select at least one menu item';
  END IF;
  IF jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Select at least one menu item';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.branches b WHERE b.id=p_branch_id AND b.tenant_id=v_tenant_id AND b.is_active) THEN
    RAISE EXCEPTION 'Branch not found';
  END IF;

  IF p_promotion_id IS NULL THEN
    INSERT INTO public.menu_promotions(tenant_id,branch_id,name,starts_at,ends_at,enabled,discount_type,discount_value)
    VALUES(v_tenant_id,p_branch_id,btrim(p_name),p_starts_at,p_ends_at,COALESCE(p_enabled,true),p_discount_type,p_discount_value)
    RETURNING id INTO v_id;
  ELSE
    UPDATE public.menu_promotions SET name=btrim(p_name), starts_at=p_starts_at,
      ends_at=p_ends_at, enabled=COALESCE(p_enabled,true), discount_type=p_discount_type,
      discount_value=p_discount_value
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
    IF p_discount_type = 'percentage' THEN
      v_sale_price := round(COALESCE(v_menu_item.price,0) * (100 - p_discount_value) / 100, 2);
    ELSE
      v_sale_price := round(COALESCE(v_menu_item.price,0) - p_discount_value, 2);
    END IF;
    IF v_sale_price < 0 OR v_sale_price >= COALESCE(v_menu_item.price,0) THEN
      RAISE EXCEPTION 'Discount must leave each item price below its regular price and not below zero';
    END IF;
    INSERT INTO public.menu_promotion_items(promotion_id,tenant_id,branch_id,menu_item_id,original_price,sale_price)
    VALUES(v_id,v_tenant_id,p_branch_id,v_menu_item.id,COALESCE(v_menu_item.price,0),v_sale_price);
    v_count := v_count + 1;
  END LOOP;
  IF v_count=0 THEN RAISE EXCEPTION 'Select at least one menu item'; END IF;
  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.save_menu_promotion(uuid,uuid,text,timestamptz,timestamptz,boolean,jsonb,text,numeric) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.save_menu_promotion(uuid,uuid,text,timestamptz,timestamptz,boolean,jsonb,text,numeric) TO authenticated;
