-- Cloud election rehearsal schema; applied to the production Supabase project.
create table if not exists public.xh_election_candidates (
 id uuid primary key default gen_random_uuid(),
 election_type text not null check (election_type in ('president','local','party_list')),
 district text,
 name text not null check (char_length(btrim(name)) between 1 and 40),
 party text not null check (char_length(btrim(party)) between 1 and 80),
 bio text not null default '' check (char_length(bio) <= 800),
 active boolean not null default true,
 vote_count integer not null default 0 check (vote_count >= 0),
 created_by uuid not null references auth.users(id) on delete restrict,
 created_at timestamptz not null default now(),
 constraint xh_election_candidate_district_check check ((election_type='local' and district in ('红日市选区','明城市选区','红旗市选区')) or (election_type<>'local' and district is null))
);
create unique index if not exists xh_election_candidates_unique_name on public.xh_election_candidates(election_type,coalesce(district,''),name,party);
create index if not exists xh_election_candidates_type_idx on public.xh_election_candidates(election_type,district,active);
create table if not exists public.xh_election_ballots (
 id uuid primary key default gen_random_uuid(),
 election_type text not null check (election_type in ('president','local','party_list')),
 district text,
 voter_id uuid not null references auth.users(id) on delete restrict,
 selections jsonb not null check (jsonb_typeof(selections)='array'),
 created_at timestamptz not null default now(),
 constraint xh_election_ballot_district_check check ((election_type='local' and district in ('红日市选区','明城市选区','红旗市选区')) or (election_type<>'local' and district is null))
);
create unique index if not exists xh_election_ballots_one_per_voter on public.xh_election_ballots(election_type,coalesce(district,''),voter_id);
alter table public.xh_election_candidates enable row level security;
alter table public.xh_election_ballots enable row level security;
drop policy if exists xh_election_candidates_read on public.xh_election_candidates;
create policy xh_election_candidates_read on public.xh_election_candidates for select to authenticated using (true);
drop policy if exists xh_election_candidates_insert on public.xh_election_candidates;
create policy xh_election_candidates_insert on public.xh_election_candidates for insert to authenticated with check (created_by=(select auth.uid()) and ((select private.is_superadmin()) or (select private.can_manage('election','create'))));
drop policy if exists xh_election_candidates_update on public.xh_election_candidates;
create policy xh_election_candidates_update on public.xh_election_candidates for update to authenticated using ((select private.is_superadmin()) or (select private.can_manage('election','update'))) with check ((select private.is_superadmin()) or (select private.can_manage('election','update')));
drop policy if exists xh_election_candidates_delete on public.xh_election_candidates;
create policy xh_election_candidates_delete on public.xh_election_candidates for delete to authenticated using ((select private.is_superadmin()) or (select private.can_manage('election','delete')));
drop policy if exists xh_election_ballots_own_read on public.xh_election_ballots;
create policy xh_election_ballots_own_read on public.xh_election_ballots for select to authenticated using (voter_id=(select auth.uid()));
drop policy if exists xh_election_ballots_own_insert on public.xh_election_ballots;
create policy xh_election_ballots_own_insert on public.xh_election_ballots for insert to authenticated with check (voter_id=(select auth.uid()));
create or replace function private.xh_validate_election_ballot()
returns trigger language plpgsql security definer set search_path = pg_catalog, public, private as $$
declare v_count integer; v_id uuid; v_found integer;
begin
 v_count:=jsonb_array_length(new.selections);
 if new.election_type='local' and v_count<>5 then raise exception '地方直选必须选择五名不同候选人'; end if;
 if new.election_type in ('president','party_list') and v_count<>1 then raise exception '该类选举必须且只能选择一名候选人'; end if;
 if (select count(distinct value) from jsonb_array_elements_text(new.selections))<>v_count then raise exception '选票中存在重复候选人'; end if;
 for v_id in select value::uuid from jsonb_array_elements_text(new.selections) loop
  select count(*) into v_found from public.xh_election_candidates c where c.id=v_id and c.active=true and c.election_type=new.election_type and coalesce(c.district,'')=coalesce(new.district,'');
  if v_found<>1 then raise exception '候选人不存在、已停用或不属于当前选区'; end if;
 end loop;
 return new;
end; $$;
revoke all on function private.xh_validate_election_ballot() from public,anon,authenticated;
drop trigger if exists xh_election_ballot_validate on public.xh_election_ballots;
create trigger xh_election_ballot_validate before insert on public.xh_election_ballots for each row execute function private.xh_validate_election_ballot();
create or replace function private.xh_guard_election_candidate_update()
returns trigger language plpgsql security definer set search_path = pg_catalog, public, private as $$
begin
 if current_setting('xh.election_internal_update',true)='on' then return new; end if;
 if new.vote_count is distinct from old.vote_count then raise exception '候选人票数只能由数据库选票触发器更新'; end if;
 return new;
end; $$;
revoke all on function private.xh_guard_election_candidate_update() from public,anon,authenticated;
drop trigger if exists xh_election_candidate_guard_update on public.xh_election_candidates;
create trigger xh_election_candidate_guard_update before update on public.xh_election_candidates for each row execute function private.xh_guard_election_candidate_update();
create or replace function private.xh_increment_election_candidate_votes()
returns trigger language plpgsql security definer set search_path = pg_catalog, public, private as $$
declare v_count integer;
begin
 perform set_config('xh.election_internal_update','on',true);
 update public.xh_election_candidates set vote_count=vote_count+1 where id in (select value::uuid from jsonb_array_elements_text(new.selections));
 get diagnostics v_count=row_count;
 perform set_config('xh.election_internal_update','off',true);
 if v_count<>jsonb_array_length(new.selections) then raise exception '选票计数失败，事务已回滚'; end if;
 return new;
end; $$;
revoke all on function private.xh_increment_election_candidate_votes() from public,anon,authenticated;
drop trigger if exists xh_election_ballot_count on public.xh_election_ballots;
create trigger xh_election_ballot_count after insert on public.xh_election_ballots for each row execute function private.xh_increment_election_candidate_votes();
grant select,insert,update,delete on public.xh_election_candidates to authenticated;
grant select,insert on public.xh_election_ballots to authenticated;
