-- Cloud deliberation and voting tables. Applied to the production Supabase project.
create table if not exists public.xh_poll_topics (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  description text not null check (char_length(btrim(description)) between 1 and 1500),
  options jsonb not null check (jsonb_typeof(options) = 'array' and jsonb_array_length(options) between 2 and 6),
  results jsonb not null default '{}'::jsonb,
  total_votes integer not null default 0 check (total_votes >= 0),
  status text not null default 'open' check (status in ('open','closed')),
  created_by uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  closed_at timestamptz
);
create index if not exists xh_poll_topics_status_created_idx on public.xh_poll_topics(status, created_at desc);
create table if not exists public.xh_poll_ballots (
  id uuid primary key default gen_random_uuid(),
  poll_id uuid not null references public.xh_poll_topics(id) on delete restrict,
  user_id uuid not null references auth.users(id) on delete restrict,
  choice_key text not null check (choice_key ~ '^option_[0-5]$'),
  created_at timestamptz not null default now(),
  constraint xh_poll_ballots_one_per_user unique (poll_id, user_id)
);
create index if not exists xh_poll_ballots_user_idx on public.xh_poll_ballots(user_id, poll_id);
alter table public.xh_poll_topics enable row level security;
alter table public.xh_poll_ballots enable row level security;
drop policy if exists xh_poll_topics_authenticated_read on public.xh_poll_topics;
create policy xh_poll_topics_authenticated_read on public.xh_poll_topics for select to authenticated using (true);
drop policy if exists xh_poll_topics_authorized_insert on public.xh_poll_topics;
create policy xh_poll_topics_authorized_insert on public.xh_poll_topics for insert to authenticated with check (created_by = (select auth.uid()) and ((select private.is_superadmin()) or (select private.can_manage('parliament','create'))));
drop policy if exists xh_poll_topics_authorized_update on public.xh_poll_topics;
create policy xh_poll_topics_authorized_update on public.xh_poll_topics for update to authenticated using (created_by = (select auth.uid()) or (select private.is_superadmin()) or (select private.can_manage('parliament','update'))) with check (created_by = (select auth.uid()) or (select private.is_superadmin()) or (select private.can_manage('parliament','update')));
drop policy if exists xh_poll_topics_authorized_delete on public.xh_poll_topics;
create policy xh_poll_topics_authorized_delete on public.xh_poll_topics for delete to authenticated using ((select private.is_superadmin()) or (select private.can_manage('parliament','delete')));
drop policy if exists xh_poll_ballots_own_read on public.xh_poll_ballots;
create policy xh_poll_ballots_own_read on public.xh_poll_ballots for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists xh_poll_ballots_own_insert_open_topic on public.xh_poll_ballots;
create policy xh_poll_ballots_own_insert_open_topic on public.xh_poll_ballots for insert to authenticated with check (user_id = (select auth.uid()) and exists (select 1 from public.xh_poll_topics p where p.id = poll_id and p.status = 'open' and p.options ? choice_key));
create or replace function private.xh_guard_poll_topic_update()
returns trigger language plpgsql security definer set search_path = pg_catalog, public, private as $$
begin
  if current_setting('xh.poll_internal_update', true) = 'on' then return new; end if;
  if new.title is distinct from old.title or new.description is distinct from old.description or new.options is distinct from old.options or new.results is distinct from old.results or new.total_votes is distinct from old.total_votes or new.created_by is distinct from old.created_by or new.created_at is distinct from old.created_at then
    raise exception '议题正文、选项和计票结果不可直接修改';
  end if;
  if old.status = 'closed' and new.status <> 'closed' then raise exception '已封存议题不得重新开放'; end if;
  if new.status not in ('open','closed') then raise exception '无效的议题状态'; end if;
  if new.status = 'closed' and new.closed_at is null then new.closed_at := now(); end if;
  return new;
end; $$;
revoke all on function private.xh_guard_poll_topic_update() from public, anon, authenticated;
drop trigger if exists xh_poll_topic_guard_update on public.xh_poll_topics;
create trigger xh_poll_topic_guard_update before update on public.xh_poll_topics for each row execute function private.xh_guard_poll_topic_update();
create or replace function private.xh_increment_poll_results()
returns trigger language plpgsql security definer set search_path = pg_catalog, public, private as $$
declare v_updated integer;
begin
  perform set_config('xh.poll_internal_update','on',true);
  update public.xh_poll_topics set results = jsonb_set(coalesce(results,'{}'::jsonb),array[new.choice_key],to_jsonb(coalesce((results->>new.choice_key)::integer,0)+1),true), total_votes = total_votes + 1 where id = new.poll_id and status = 'open';
  get diagnostics v_updated = row_count;
  perform set_config('xh.poll_internal_update','off',true);
  if v_updated = 0 then raise exception '议题已结束或不存在，无法接收选票'; end if;
  return new;
end; $$;
revoke all on function private.xh_increment_poll_results() from public, anon, authenticated;
drop trigger if exists xh_poll_ballot_increment on public.xh_poll_ballots;
create trigger xh_poll_ballot_increment after insert on public.xh_poll_ballots for each row execute function private.xh_increment_poll_results();
grant select, insert, update, delete on public.xh_poll_topics to authenticated;
grant select, insert on public.xh_poll_ballots to authenticated;
