-- Public waiter reads only names of linked ingredients for the already-public,
-- available menu. No inventory state, recipe quantities or staff data is exposed.
CREATE OR REPLACE FUNCTION public.get_public_waiter_menu(p_slug text, p_branch_slug text)
RETURNS SETOF jsonb
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT detail || pg_catalog.jsonb_build_object(
    'ingredient_names',
    COALESCE((
      SELECT pg_catalog.jsonb_agg(names.name ORDER BY names.name)
      FROM (
        SELECT DISTINCT ingredient.name
        FROM public.menu_item_ingredients AS relation
        JOIN public.menu_ingredients AS ingredient
          ON ingredient.id = relation.ingredient_id
         AND ingredient.tenant_id = relation.tenant_id
         AND ingredient.branch_id = relation.branch_id
        WHERE relation.menu_item_id = (detail ->> 'id')::uuid
          AND relation.tenant_id = (detail ->> 'tenant_id')::uuid
          AND relation.branch_id = (detail ->> 'branch_id')::uuid
          AND ingredient.available IS TRUE
      ) AS names
    ), '[]'::jsonb)
  )
  FROM public.get_public_menu_item_details(p_slug, p_branch_slug) AS menu(detail);
$function$;

REVOKE ALL ON FUNCTION public.get_public_waiter_menu(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_waiter_menu(text, text) TO anon, authenticated;
COMMENT ON FUNCTION public.get_public_waiter_menu(text, text) IS
  'Available public branch menu plus declared ingredient names for AI waiter; not a complete recipe or an allergen-safety assertion.';
