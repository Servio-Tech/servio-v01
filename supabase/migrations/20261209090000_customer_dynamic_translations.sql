create table if not exists public.customer_translations (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  branch_id uuid not null references public.branches(id) on delete cascade,
  entity_type text not null check (entity_type in ('menu_item','category','addon','promotion','ui')),
  entity_id text not null,
  field text not null check (field in ('name','description','label','title','body')),
  locale text not null check (locale in ('ar','en','ur','fil','id','tr')),
  source_hash text not null check (source_hash ~ '^[0-9a-f]{64}$'),
  translation_version integer not null default 1 check (translation_version > 0),
  translated_text text not null check (length(btrim(translated_text)) between 1 and 2000),
  status text not null default 'ready' check (status in ('pending','ready','failed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, branch_id, entity_type, entity_id, field, locale, source_hash, translation_version)
);

create index if not exists customer_translations_scope_lookup
  on public.customer_translations (tenant_id, branch_id, locale, entity_type, entity_id, field, source_hash);

alter table public.customer_translations enable row level security;
revoke all on public.customer_translations from anon, authenticated;

create or replace function public.get_public_customer_translations(
  p_slug text,
  p_branch_slug text,
  p_locale text,
  p_entries jsonb
)
returns table(entity_type text, entity_id text, field text, locale text, source_hash text, translation_version integer, translated_text text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tenant_id uuid;
  v_branch_id uuid;
begin
  if p_locale not in ('ar', 'en', 'ur', 'fil', 'id', 'tr') then
    return;
  end if;

  select s.tenant_id, b.id
    into v_tenant_id, v_branch_id
  from public.store s
  join public.branches b on b.tenant_id = s.tenant_id and b.slug = nullif(btrim(p_branch_slug), '') and b.is_active
  where lower(s.store_slug) = lower(btrim(p_slug))
  limit 1;

  if v_tenant_id is null or v_branch_id is null then
    return;
  end if;

  return query
  select t.entity_type, t.entity_id, t.field, t.locale, t.source_hash, t.translation_version, t.translated_text
  from public.customer_translations t
  join jsonb_to_recordset(coalesce(p_entries, '[]'::jsonb)) as e(
    entity_type text, entity_id text, field text, locale text, source_hash text, translation_version integer
  ) on e.entity_type = t.entity_type
    and e.entity_id = t.entity_id
    and e.field = t.field
    and e.locale = t.locale
    and e.source_hash = t.source_hash
    and e.translation_version = t.translation_version
  where t.tenant_id = v_tenant_id
    and t.branch_id = v_branch_id
    and t.locale = p_locale;
end;
$$;

revoke all on function public.get_public_customer_translations(text, text, text, jsonb) from public, authenticated;
grant execute on function public.get_public_customer_translations(text, text, text, jsonb) to anon;
