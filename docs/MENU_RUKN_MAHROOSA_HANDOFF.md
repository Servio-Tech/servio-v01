# Rukn Mahrousa menu handoff

Date: 2026-12-06

## Verified Supabase scope

- Project: `Servio_V1.0` (`ilsedfirfdrbipsvxopu`)
- Tenant: `ركن المحروسة` / slug `mahrosa`
- Tenant ID: `596e1fb6-b52d-484f-97b6-a1c6a7be1c9d`
- Active branch: `ركن المحروسة` / slug `main`
- Branch ID: `fa5f4401-f271-4dcb-baf6-2f749857bc85`
- Zafran tenant remains separate: slug `zafran`, tenant ID `c9d87a1d-549d-4d1f-a6a9-a634d0a0ca28`.

## Current verified catalog

The database currently contains the Rukn Mahrousa catalog scoped by both tenant and branch. The verified categories are:

- الساندوتشات
- مشويات
- محاشي وأطباق جانبية
- الإضافات
- أطباق اللحوم
- طواجن
- البط والحمام
- أطباق الدجاج
- المكرونات

The latest verification query returned 58 menu items across these categories. Existing compatibility arrays are populated for the main meal categories (typically pointing to rice and/or mixed mahashi items); sandwich, pasta, and the add-on item currently have no declared recommendations.

## Language and translation milestone

- Migration file: `supabase/migrations/20261206180000_menu_bilingual_fields.sql`
- Applied Supabase migration: `menu_bilingual_fields_fix` (project `ilsedfirfdrbipsvxopu`)
- Added nullable `menu_items.name_en`, `menu_items.description_en`, and `categories.name_en`.
- The manager can enter optional English item/category names and descriptions; no duplicate entry is required.
- The customer menu uses English values when the customer selects English and falls back to Arabic when a translation is empty.
- Existing Arabic values and all tenant/branch scoping remain unchanged. No Zafran rows were copied or updated.

## Source evidence

The menu reference photos are stored locally in `restore-artifacts/page-1-upright.png` and `restore-artifacts/page-2-upright.png`. The source recovery notes and translation context were recovered from the previous Manus task. The current GitHub base was cloned from `Tappo-Tech/servio-v01`, branch `main`, at the then-current commit before this handoff.

## Previous task checkpoint

The previous task reported 193 passing tests, one skipped test, and a successful build after the Urdu RTL direction work. This checkout now passes 187 tests, with one skipped external-jsdom test, and has a successful production build. The count differs because this GitHub checkout contains the current test set; no prior passing coverage was intentionally removed.

## Next safe steps

1. Populate reviewed English translations for the 58 Mahrousa items/categories if the restaurant supplies or approves the wording; the schema and UI are ready.
2. Compare the 58 existing rows against the two menu photos, adding only clearly legible missing rows.
3. Use an idempotent, tenant-and-branch-scoped migration for any catalog changes.
4. Add/verify compatibility relationships only between Rukn Mahrousa rows.
5. Commit and push each completed milestone, then update this handoff with the commit and migration identifiers.
