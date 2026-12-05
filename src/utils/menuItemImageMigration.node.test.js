import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const migration = await readFile(new URL("../../supabase/migrations/20261205140000_preserve_omitted_menu_item_image.sql", import.meta.url), "utf8");
const oldDefinition = await readFile(new URL("../../supabase/migrations/20261103003000_fix_menu_category_uuid_text.sql", import.meta.url), "utf8");

// Translate only the PostgreSQL boundary/space notation used by this migration
// so fixtures can verify its targeted text transformation without a database.
const postgresPattern = migration.match(/v_assignment_pattern constant text := '([^']+)'/)[1];
const pattern = () => new RegExp(postgresPattern.replaceAll("\\m", "\\b").replaceAll("\\M", "\\b").replaceAll("[[:space:]]", "\\s"), "g");
const replacement = migration.match(/v_new_assignment constant text := '((?:[^']|'')*)';/)[1].replaceAll("''", "'");

test("image migration targets the private implementation before the legacy public function", () => {
  assert.ok(migration.indexOf("servio_subscription_private.save_menu_item_with_ingredients") < migration.indexOf("public.save_menu_item_with_ingredients"));
  assert.match(migration, /pg_catalog\.pg_get_functiondef\(v_function\)/);
  assert.match(migration, /IF v_match_count <> 1 THEN/);
  assert.match(migration, /EXECUTE pg_catalog\.regexp_replace\(v_definition, v_assignment_pattern, v_new_assignment, 'g'\)/);
  assert.doesNotMatch(migration, /CREATE OR REPLACE FUNCTION|GRANT EXECUTE|REVOKE ALL/);
});

test("targeted migration changes one spaced or compact assignment and nothing else", () => {
  const compactDefinition = "BEGIN IF NOT public.is_current_tenant_admin() THEN RAISE EXCEPTION 'Denied'; END IF; UPDATE public.menu_items SET name=v_item.name,image=v_item.image,price=v_item.price WHERE id=v_item.id AND tenant_id=v_tenant_id AND branch_id=v_branch_id; INSERT INTO public.menu_items(image) VALUES(v_item.image); END;";
  for (const definition of [oldDefinition, compactDefinition]) {
    const matches = [...definition.matchAll(pattern())];
    assert.equal(matches.length, 1);
    const transformed = definition.replace(pattern(), replacement);
    const expected = definition.slice(0, matches[0].index) + replacement + definition.slice(matches[0].index + matches[0][0].length);
    assert.equal(transformed, expected);
    assert.ok(transformed.includes("image = CASE WHEN p_item ? 'image' THEN v_item.image ELSE image END"));
    assert.equal(transformed.replace(replacement, matches[0][0]), definition);
  }
});

test("a subscription wrapper has no target assignment, so migration cannot replace its service guard", () => {
  const wrapper = "BEGIN IF auth.role()='authenticated' AND NOT public.platform_subscription_current_user_allowed() THEN RAISE EXCEPTION 'Service unavailable' USING ERRCODE='42501'; END IF; PERFORM servio_subscription_private.save_menu_item_with_ingredients($1,$2); RETURN; END;";
  assert.equal([...wrapper.matchAll(pattern())].length, 0);
  assert.equal(wrapper.replace(pattern(), replacement), wrapper);
});
