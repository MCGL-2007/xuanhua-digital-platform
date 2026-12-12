create table if not exists public.parliament_items (
  id uuid primary key default gen_random_uuid(),
  item_type text not null check (item_type in ('bill','meeting','minutes','vote')),
  title text not null check (length(trim(title)) between 1 and 200),
  body text not null default '',
  status text not null default 'draft' check (status in ('draft','submitted','under_review','approved','rejected','archived')),
  submitted_by uuid not null references public.profiles(id) on delete restrict,
  meeting_at timestamptz,
  decision_text text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists parliament_items_status_created_idx on public.parliament_items(status, created_at desc);
create index if not exists parliament_items_type_created_idx on public.parliament_items(item_type, created_at desc);
alter table public.parliament_items enable row level security;
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.parliament_items to authenticated;
create policy "parliament read own or authorized" on public.parliament_items for select to authenticated
using (submitted_by = (select auth.uid()) or (select private.is_superadmin()) or (select private.can_manage('parliament','read')));
create policy "parliament submit own" on public.parliament_items for insert to authenticated
with check (submitted_by = (select auth.uid()) and status in ('draft','submitted'));
create policy "parliament authorized update" on public.parliament_items for update to authenticated
using ((submitted_by = (select auth.uid()) and status in ('draft','submitted')) or (select private.is_superadmin()) or (select private.can_manage('parliament','update')))
with check ((submitted_by = (select auth.uid()) and status in ('draft','submitted')) or (select private.is_superadmin()) or (select private.can_manage('parliament','update')));
create policy "parliament authorized delete" on public.parliament_items for delete to authenticated
using ((select private.is_superadmin()) or (select private.can_manage('parliament','delete')));
