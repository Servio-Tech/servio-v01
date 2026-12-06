-- Optional English fields for menu presentation. Arabic remains the source-of-truth fallback.
ALTER TABLE public.menu_items
  ADD COLUMN IF NOT EXISTS name_en text,
  ADD COLUMN IF NOT EXISTS description_en text;

ALTER TABLE public.categories
  ADD COLUMN IF NOT EXISTS name_en text;

-- Persist optional translations through the existing branch-scoped manager RPC.
CREATE OR REPLACE FUNCTION public.save_menu_item_with_ingredients(p_item jsonb,p_ingredient_ids uuid[] DEFAULT ARRAY[]::uuid[])
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_tenant_id uuid:=public.current_tenant_id(); v_branch_id uuid; v_item public.menu_items%ROWTYPE; v_exists boolean; v_primary uuid;
BEGIN
 IF v_tenant_id IS NULL OR NOT public.is_current_tenant_admin() THEN RAISE EXCEPTION 'Not authorized' USING ERRCODE='42501'; END IF;
 v_item:=pg_catalog.jsonb_populate_record(NULL::public.menu_items,p_item); v_branch_id:=COALESCE(v_item.branch_id,(SELECT b.id FROM public.branches b WHERE b.tenant_id=v_tenant_id AND b.slug='main' LIMIT 1));
 IF v_item.id IS NULL THEN v_item.id:=pg_catalog.gen_random_uuid(); END IF; v_item.name:=pg_catalog.btrim(v_item.name);
 IF v_item.name IS NULL OR v_item.name='' OR v_item.price IS NULL OR v_item.price<0 THEN RAISE EXCEPTION 'Menu item name and a non-negative price are required'; END IF;
 IF v_branch_id IS NULL OR NOT EXISTS(SELECT 1 FROM public.branches b WHERE b.id=v_branch_id AND b.tenant_id=v_tenant_id AND b.is_active) THEN RAISE EXCEPTION 'Branch is required'; END IF;
 IF COALESCE(v_item.category_id,'all') <> 'all' AND NOT EXISTS(SELECT 1 FROM public.categories c WHERE c.id=v_item.category_id AND c.tenant_id=v_tenant_id AND c.branch_id=v_branch_id) THEN RAISE EXCEPTION 'Category does not belong to branch'; END IF;
 IF EXISTS(SELECT 1 FROM pg_catalog.unnest(COALESCE(p_ingredient_ids,ARRAY[]::uuid[])) r LEFT JOIN public.menu_ingredients i ON i.id=r AND i.tenant_id=v_tenant_id AND i.branch_id=v_branch_id WHERE r IS NOT NULL AND i.id IS NULL) THEN RAISE EXCEPTION 'Ingredient does not belong to branch'; END IF;
 SELECT EXISTS(SELECT 1 FROM public.menu_items mi WHERE mi.id=v_item.id AND mi.tenant_id=v_tenant_id AND mi.branch_id=v_branch_id FOR UPDATE) INTO v_exists;
 IF v_exists THEN SELECT x.ingredient_id INTO v_primary FROM public.menu_item_ingredients x WHERE x.tenant_id=v_tenant_id AND x.branch_id=v_branch_id AND x.menu_item_id=v_item.id AND x.is_primary LIMIT 1;
  UPDATE public.menu_items SET name=v_item.name,name_en=NULLIF(pg_catalog.btrim(v_item.name_en),''),price=v_item.price,category_id=COALESCE(v_item.category_id,'all'),description=v_item.description,description_en=NULLIF(pg_catalog.btrim(v_item.description_en),''),image=v_item.image,allergens=v_item.allergens,available=COALESCE(v_item.available,true),recommendation_item_ids=COALESCE(v_item.recommendation_item_ids,ARRAY[]::uuid[]),addon_options=COALESCE(v_item.addon_options,ARRAY[]::text[]),free_addon_item_ids=COALESCE(v_item.free_addon_item_ids,ARRAY[]::uuid[]),max_addons=COALESCE(v_item.max_addons,0) WHERE id=v_item.id AND tenant_id=v_tenant_id AND branch_id=v_branch_id;
 ELSE INSERT INTO public.menu_items(id,name,name_en,price,category_id,description,description_en,image,allergens,available,recommendation_item_ids,addon_options,free_addon_item_ids,max_addons,tenant_id,branch_id) VALUES(v_item.id,v_item.name,NULLIF(pg_catalog.btrim(v_item.name_en),''),v_item.price,COALESCE(v_item.category_id,'all'),v_item.description,NULLIF(pg_catalog.btrim(v_item.description_en),''),v_item.image,v_item.allergens,COALESCE(v_item.available,true),COALESCE(v_item.recommendation_item_ids,ARRAY[]::uuid[]),COALESCE(v_item.addon_options,ARRAY[]::text[]),COALESCE(v_item.free_addon_item_ids,ARRAY[]::uuid[]),COALESCE(v_item.max_addons,0),v_tenant_id,v_branch_id); END IF;
 DELETE FROM public.menu_item_ingredients WHERE menu_item_id=v_item.id AND tenant_id=v_tenant_id AND branch_id=v_branch_id;
 INSERT INTO public.menu_item_ingredients(tenant_id,branch_id,menu_item_id,ingredient_id,is_primary) SELECT v_tenant_id,v_branch_id,v_item.id,x,false FROM pg_catalog.unnest(COALESCE(p_ingredient_ids,ARRAY[]::uuid[])) x;
END; $$;
GRANT EXECUTE ON FUNCTION public.save_menu_item_with_ingredients(jsonb,uuid[]) TO authenticated;

-- Public output is still branch-scoped and exposes only the menu presentation fields.
CREATE OR REPLACE FUNCTION public.get_public_menu_item_details(p_slug text, p_branch_slug text)
RETURNS SETOF jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
  SELECT jsonb_build_object(
    'id', m.id, 'created_at', m.created_at, 'name', m.name, 'name_en', m.name_en,
    'price', m.price, 'category_id', m.category_id, 'description', m.description,
    'description_en', m.description_en, 'allergens', m.allergens,
    'available', m.available, 'tenant_id', m.tenant_id, 'branch_id', m.branch_id,
    'recommendation_item_ids', m.recommendation_item_ids, 'addon_options', m.addon_options,
    'free_addon_item_ids', m.free_addon_item_ids, 'max_addons', m.max_addons
  )
  FROM public.menu_items AS m
  WHERE m.branch_id = public.resolve_branch_id(p_slug, p_branch_slug)
    AND m.available IS TRUE
    AND NOT EXISTS (
      SELECT 1 FROM public.menu_item_ingredients AS relation
      LEFT JOIN public.menu_ingredients AS ingredient
        ON ingredient.id = relation.ingredient_id
       AND ingredient.tenant_id = relation.tenant_id AND ingredient.branch_id = relation.branch_id
      WHERE relation.menu_item_id = m.id
        AND relation.tenant_id = m.tenant_id AND relation.branch_id = m.branch_id
        AND (ingredient.id IS NULL OR ingredient.available IS NOT TRUE)
    );
$function$;
REVOKE ALL ON FUNCTION public.get_public_menu_item_details(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_menu_item_details(text, text) TO anon, authenticated;
