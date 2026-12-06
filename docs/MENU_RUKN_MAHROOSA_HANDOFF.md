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

The latest verification query returned 58 menu items across these categories. Existing compatibility arrays are populated for the main meal categories (typically pointing to rice and/or mixed mahashi items); sandwich, pasta, and the add-on item currently have no declared recommendations. No production write was made in this milestone.

## Source evidence

The menu reference photos are stored locally in `restore-artifacts/page-1-upright.png` and `restore-artifacts/page-2-upright.png`. The source recovery notes and translation context were recovered from the previous Manus task. The current GitHub base was cloned from `Tappo-Tech/servio-v01`, branch `main`, at the then-current commit before this handoff.

## Previous task checkpoint

The previous task reported 193 passing tests, one skipped test, and a successful build after the Urdu RTL direction work. The next implementation must preserve that state and should not re-import any Zafran seed or attachment.

## Next safe steps

1. Compare the 58 existing rows against the two menu photos, adding only clearly legible missing rows.
2. Use an idempotent, tenant-and-branch-scoped migration for any catalog changes.
3. Add/verify compatibility relationships only between Rukn Mahrousa rows.
4. Run the project test suite and production build.
5. Commit and push each completed milestone, then update this handoff with the commit and migration identifiers.
