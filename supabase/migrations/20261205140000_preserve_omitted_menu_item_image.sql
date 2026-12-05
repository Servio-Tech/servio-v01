-- Keep the live subscription wrapper, authorization/tenant/branch validation,
-- INSERT behavior, function settings and existing grants unchanged. Installations
-- with subscription gating store the original implementation in the private
-- schema; older installations still have the implementation in public.
DO $migration$
DECLARE
  v_function regprocedure;
  v_definition text;
  v_match_count bigint;
  v_assignment_pattern constant text := '\mimage[[:space:]]*=[[:space:]]*v_item[.]image\M';
  v_new_assignment constant text := 'image = CASE WHEN p_item ? ''image'' THEN v_item.image ELSE image END';
BEGIN
  v_function := pg_catalog.to_regprocedure('servio_subscription_private.save_menu_item_with_ingredients(jsonb,uuid[])');
  IF v_function IS NULL THEN
    v_function := pg_catalog.to_regprocedure('public.save_menu_item_with_ingredients(jsonb,uuid[])');
  END IF;
  IF v_function IS NULL THEN
    RAISE EXCEPTION 'save_menu_item_with_ingredients(jsonb,uuid[]) implementation not found';
  END IF;

  v_definition := pg_catalog.pg_get_functiondef(v_function);
  -- Fail closed if the implementation has drifted (or only a wrapper exists).
  -- Whitespace varies between the compact live function and older migrations.
  SELECT pg_catalog.count(*) INTO v_match_count
  FROM pg_catalog.regexp_matches(v_definition, v_assignment_pattern, 'g');
  IF v_match_count <> 1 THEN
    RAISE EXCEPTION 'Expected exactly one menu image assignment in %, found %', v_function, v_match_count;
  END IF;

  -- Change this assignment only; do not reconstruct guards, fields or grants.
  EXECUTE pg_catalog.regexp_replace(v_definition, v_assignment_pattern, v_new_assignment, 'g');
END;
$migration$;
