-- Xuanhua representative credential lifecycle.
-- The superadmin account is the Federation President in the current platform model.
create sequence if not exists public.xh_representative_number_seq;

create table if not exists public.representative_applications (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.profiles(id) on delete cascade,
 institution text not null check(length(trim(institution)) between 2 and 160),
 position text not null check(length(trim(position)) between 1 and 100),
 term_start date not null,
 term_end date not null,
 qualification_note text not null default '' check(length(qualification_note)<=1200),
 status text not null default 'pending' check(status in ('pending','approved','rejected')),
 submitted_at timestamptz not null default now(),
 reviewed_by uuid references public.profiles(id),
 reviewed_at timestamptz,
 review_note text not null default '',
 check(term_end>=term_start)
);
create index if not exists representative_applications_user_idx
 on public.representative_applications(user_id,submitted_at desc);
create index if not exists representative_applications_pending_idx
 on public.representative_applications(submitted_at) where status='pending';

alter table public.representative_applications enable row level security;
revoke all on public.representative_applications from anon,authenticated,public;
grant select on public.representative_applications to authenticated;
drop policy if exists "representative applications own or president read" on public.representative_applications;
create policy "representative applications own or president read"
 on public.representative_applications for select to authenticated
 using(user_id=(select auth.uid()) or exists(
  select 1 from public.profiles p where p.id=(select auth.uid())
   and p.role='superadmin' and p.active
 ));
drop policy if exists "representative applications own pending create" on public.representative_applications;
-- Applications are submitted only through the validated SECURITY DEFINER RPC.
-- Direct table INSERT is intentionally unavailable to client roles.

create table if not exists public.representative_registry (
 id uuid primary key default gen_random_uuid(),
 application_id uuid not null unique references public.representative_applications(id),
 user_id uuid not null references public.profiles(id) on delete cascade,
 representative_number text not null unique,
 full_name text not null,
 institution text not null,
 position text not null,
 term_start date not null,
 term_end date not null,
 status text not null default 'active'
  check(status in ('active','expired','terminated','revoked')),
 issued_at timestamptz not null default now(),
 issued_by uuid not null references public.profiles(id),
 ended_at timestamptz,
 ended_by uuid references public.profiles(id),
 end_note text not null default '',
 check(term_end>=term_start)
);
create index if not exists representative_registry_user_idx
 on public.representative_registry(user_id,issued_at desc);
create index if not exists representative_registry_active_idx
 on public.representative_registry(status,term_end);
alter table public.representative_registry enable row level security;
revoke all on public.representative_registry from anon,authenticated,public;
grant select on public.representative_registry to authenticated;
drop policy if exists "representative registry own or president read" on public.representative_registry;
create policy "representative registry own or president read"
 on public.representative_registry for select to authenticated
 using(user_id=(select auth.uid()) or exists(
  select 1 from public.profiles p where p.id=(select auth.uid())
   and p.role='superadmin' and p.active
 ));

create table if not exists public.representative_credential_events (
 id bigint generated always as identity primary key,
 representative_id uuid not null references public.representative_registry(id) on delete restrict,
 actor_id uuid not null references public.profiles(id),
 event_type text not null check(event_type in ('issued','term_ended','revoked')),
 detail jsonb not null default '{}'::jsonb,
 created_at timestamptz not null default now()
);
alter table public.representative_credential_events enable row level security;
revoke all on public.representative_credential_events from anon,authenticated,public;
grant select on public.representative_credential_events to authenticated;
revoke all on sequence public.representative_credential_events_id_seq from anon,authenticated,public;
drop policy if exists "representative events own or president read" on public.representative_credential_events;
create policy "representative events own or president read"
 on public.representative_credential_events for select to authenticated
 using(exists(select 1 from public.representative_registry r
  where r.id=representative_id and (r.user_id=(select auth.uid()) or exists(
   select 1 from public.profiles p where p.id=(select auth.uid())
    and p.role='superadmin' and p.active
  ))));

create or replace function private.xh_review_representative_application(
 p_application_id uuid,p_approve boolean,p_note text default ''
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 v_actor uuid:=auth.uid();
 v_app public.representative_applications%rowtype;
 v_no text;
 v_name text;
 v_id uuid;
begin
 if v_actor is null or not exists(select 1 from public.profiles p
  where p.id=v_actor and p.role='superadmin' and p.active) then
  raise exception '仅联邦总统账户可以审批代表证签发申请';
 end if;
 select * into v_app from public.representative_applications
  where id=p_application_id for update;
 if not found then raise exception '代表资格申请不存在'; end if;
 if v_app.status<>'pending' then raise exception '该申请已处理，不可重复审批'; end if;
 if not p_approve and length(trim(coalesce(p_note,'')))<2 then
  raise exception '不予批准时必须填写审批理由';
 end if;
 if p_approve then
  -- The legal name on the active citizen register is authoritative for identity documents.
  select c.legal_name into v_name from public.citizen_registry c
   where c.user_id=v_app.user_id and c.status='active';
  if not found or coalesce(trim(v_name),'')='' then
   raise exception '申请人已无有效公民登记或公民档案缺少法定姓名，不能签发代表证';
  end if;
  v_no:='XH-REP-'||to_char(now(),'YYMM')||'-'||
   lpad(nextval('public.xh_representative_number_seq')::text,6,'0');
  insert into public.representative_registry(
   application_id,user_id,representative_number,full_name,institution,
   position,term_start,term_end,issued_by
  ) values(
   v_app.id,v_app.user_id,v_no,v_name,v_app.institution,
   v_app.position,v_app.term_start,v_app.term_end,v_actor
  ) returning id into v_id;
  insert into public.representative_credential_events(
   representative_id,actor_id,event_type,detail
  ) values(v_id,v_actor,'issued',jsonb_build_object(
   'application_id',v_app.id,'representative_number',v_no
  ));
 end if;
 update public.representative_applications
  set status=case when p_approve then 'approved' else 'rejected' end,
   reviewed_by=v_actor,reviewed_at=now(),
   review_note=left(trim(coalesce(p_note,'')),1200)
  where id=p_application_id;
 insert into public.audit_logs(actor_id,action,module,record_id,detail)
 values(v_actor,'representative_application.review','representatives',p_application_id::text,
  jsonb_build_object('decision',case when p_approve then 'approved' else 'rejected' end,
   'representative_id',v_id,'representative_number',v_no,
   'note',left(trim(coalesce(p_note,'')),1200)));
 return jsonb_build_object('success',true,
  'status',case when p_approve then 'approved' else 'rejected' end,
  'representative_id',v_id,'representative_number',v_no);
end; $$;

create or replace function public.xh_review_representative_application(
 p_application_id uuid,p_approve boolean,p_note text default ''
) returns jsonb language sql security invoker set search_path='' as $$
 select private.xh_review_representative_application(p_application_id,p_approve,p_note)
$$;
revoke all on function private.xh_review_representative_application(uuid,boolean,text) from public,anon;
grant execute on function private.xh_review_representative_application(uuid,boolean,text) to authenticated;
revoke all on function public.xh_review_representative_application(uuid,boolean,text) from public,anon;
grant execute on function public.xh_review_representative_application(uuid,boolean,text) to authenticated;

create or replace function private.xh_confirm_representative_term_end(
 p_representative_id uuid,p_note text default ''
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid(); v_rep public.representative_registry%rowtype;
begin
 if v_actor is null or not exists(select 1 from public.profiles p
  where p.id=v_actor and p.role='superadmin' and p.active) then
  raise exception '仅联邦总统账户可以确认代表任期终止';
 end if;
 select * into v_rep from public.representative_registry
  where id=p_representative_id for update;
 if not found then raise exception '代表证档案不存在'; end if;
 if v_rep.status<>'active' then raise exception '该代表证已结束或失效'; end if;
 update public.representative_registry set status='expired',
  ended_at=now(),ended_by=v_actor,end_note=left(trim(coalesce(p_note,'')),1200)
  where id=p_representative_id;
 insert into public.representative_credential_events(
  representative_id,actor_id,event_type,detail
 ) values(p_representative_id,v_actor,'term_ended',
  jsonb_build_object('note',left(trim(coalesce(p_note,'')),1200)));
 return jsonb_build_object('success',true,'status','expired');
end; $$;
create or replace function public.xh_confirm_representative_term_end(
 p_representative_id uuid,p_note text default ''
) returns jsonb language sql security invoker set search_path='' as $$
 select private.xh_confirm_representative_term_end(p_representative_id,p_note)
$$;
revoke all on function private.xh_confirm_representative_term_end(uuid,text) from public,anon;
grant execute on function private.xh_confirm_representative_term_end(uuid,text) to authenticated;
revoke all on function public.xh_confirm_representative_term_end(uuid,text) from public,anon;
grant execute on function public.xh_confirm_representative_term_end(uuid,text) to authenticated;

create or replace function private.xh_submit_representative_application(
 p_institution text,p_position text,p_term_start date,p_term_end date,p_qualification_note text default ''
) returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid(); v_id uuid;
begin
 if v_actor is null or not exists(select 1 from public.profiles p
  where p.id=v_actor and p.active and p.role in ('citizen','official')) then
  raise exception '仅正常状态的玄华公民账户可以提交代表资格登记';
 end if;
 if not exists(select 1 from public.citizen_registry c
  where c.user_id=v_actor and c.status='active') then
  raise exception '须先持有有效公民身份';
 end if;
 if length(trim(coalesce(p_institution,''))) not between 2 and 160
  or length(trim(coalesce(p_position,''))) not between 1 and 100
  or p_term_start is null or p_term_end is null or p_term_end<p_term_start
  or length(coalesce(p_qualification_note,''))>1200 then
  raise exception '代表机关、职务、任期或资格说明不符合要求';
 end if;
 insert into public.representative_applications(
  user_id,institution,position,term_start,term_end,qualification_note
 ) values(v_actor,trim(p_institution),trim(p_position),p_term_start,p_term_end,
  trim(coalesce(p_qualification_note,''))) returning id into v_id;
 insert into public.audit_logs(actor_id,action,module,record_id,detail)
 values(v_actor,'representative_application.submit','representatives',v_id::text,
  jsonb_build_object('institution',trim(p_institution),'position',trim(p_position)));
 return jsonb_build_object('success',true,'application_id',v_id,'status','pending');
end; $$;
create or replace function public.xh_submit_representative_application(
 p_institution text,p_position text,p_term_start date,p_term_end date,p_qualification_note text default ''
) returns jsonb language sql security invoker set search_path='' as $$
 select private.xh_submit_representative_application(
  p_institution,p_position,p_term_start,p_term_end,p_qualification_note)
$$;
revoke all on function private.xh_submit_representative_application(text,text,date,date,text) from public,anon;
grant execute on function private.xh_submit_representative_application(text,text,date,date,text) to authenticated;
revoke all on function public.xh_submit_representative_application(text,text,date,date,text) from public,anon;
grant execute on function public.xh_submit_representative_application(text,text,date,date,text) to authenticated;
