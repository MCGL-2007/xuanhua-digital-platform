-- Official account applications are intentionally separate from citizen naturalization.
-- Public RPC entry points are SECURITY INVOKER; privileged work stays in the unexposed private schema.
create table if not exists public.official_account_applications (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.profiles(id) on delete cascade,
 requested_department text not null,
 reason text not null,
 status text not null default 'pending' check (status in ('pending','approved','rejected')),
 reviewer_id uuid references public.profiles(id) on delete set null,
 reviewer_note text not null default '',
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 reviewed_at timestamptz
);
create index if not exists official_account_applications_user_created_idx
 on public.official_account_applications(user_id,created_at desc);
create index if not exists official_account_applications_pending_idx
 on public.official_account_applications(created_at)
 where status='pending';
create unique index if not exists official_account_applications_one_pending_per_user
 on public.official_account_applications(user_id)
 where status='pending';

alter table public.official_account_applications enable row level security;
revoke all on public.official_account_applications from anon, public;
grant select on public.official_account_applications to authenticated;
drop policy if exists "official application own or superadmin read" on public.official_account_applications;
create policy "official application own or superadmin read"
 on public.official_account_applications for select to authenticated
 using (
  user_id=(select auth.uid())
  or exists(select 1 from public.profiles p
   where p.id=(select auth.uid()) and p.role='superadmin' and p.active)
 );

create or replace function private.xh_submit_official_account_application(
 p_department text, p_reason text
) returns jsonb
language plpgsql
security definer
set search_path=''
as $$
declare v_actor uuid:=auth.uid(); v_id uuid;
begin
 if v_actor is null then raise exception '请先登录'; end if;
 if length(trim(coalesce(p_department,'')))<2 or length(trim(coalesce(p_department,'')))>120 then
  raise exception '请选择有效的申请部门';
 end if;
 if length(trim(coalesce(p_reason,'')))<10 or length(trim(coalesce(p_reason,'')))>1000 then
  raise exception '申请理由须为10至1000个字符';
 end if;
 if not exists(select 1 from public.profiles p where p.id=v_actor and p.role='citizen' and p.active) then
  raise exception '仅正常状态的公民账户可以申请官方身份';
 end if;
 if not exists(select 1 from public.institutions i where i.name=trim(p_department) and i.category='department' and i.active) then
  raise exception '申请部门不存在或已停用，请刷新部门目录';
 end if;
 insert into public.official_account_applications(user_id,requested_department,reason)
 values(v_actor,trim(p_department),trim(p_reason)) returning id into v_id;
 insert into public.audit_logs(actor_id,action,module,record_id,detail)
 values(v_actor,'official_application.submit','accounts',v_id::text,
  jsonb_build_object('department',trim(p_department)));
 return jsonb_build_object('success',true,'application_id',v_id,'status','pending');
exception when unique_violation then
 raise exception '你已有一份待审核的官方身份申请，请勿重复提交';
end;
$$;

create or replace function private.xh_review_official_account_application(
 p_application_id uuid, p_approve boolean, p_note text default ''
) returns jsonb
language plpgsql
security definer
set search_path=''
as $$
declare
 v_actor uuid:=auth.uid();
 v_app public.official_account_applications%rowtype;
 v_note text:=left(trim(coalesce(p_note,'')),1000);
begin
 if v_actor is null or not exists(
  select 1 from public.profiles p where p.id=v_actor and p.role='superadmin' and p.active
 ) then raise exception '仅启用状态的总管理员可以审核官方身份申请'; end if;
 if not p_approve and length(v_note)<2 then raise exception '不予批准时必须填写审核理由'; end if;
 select * into v_app from public.official_account_applications
  where id=p_application_id for update;
 if not found then raise exception '申请记录不存在'; end if;
 if v_app.status<>'pending' then raise exception '该申请已处理，不可重复审核'; end if;
 if p_approve then
  if not exists(select 1 from public.institutions i
    where i.name=v_app.requested_department and i.category='department' and i.active) then
   raise exception '申请部门已停用或不存在，请先联系申请人重新申请';
  end if;
  update public.profiles set role='official',department=v_app.requested_department
   where id=v_app.user_id and role='citizen' and active=true;
  if not found then raise exception '申请人账户状态已变化，无法批准'; end if;
  delete from public.role_scopes where user_id=v_app.user_id;
 end if;
 update public.official_account_applications
  set status=case when p_approve then 'approved' else 'rejected' end,
      reviewer_id=v_actor,reviewer_note=v_note,reviewed_at=now(),updated_at=now()
  where id=p_application_id;
 insert into public.audit_logs(actor_id,action,module,record_id,detail)
 values(v_actor,'official_application.review','accounts',p_application_id::text,
  jsonb_build_object('approved',p_approve,'user_id',v_app.user_id,
   'department',v_app.requested_department,'note',v_note));
 return jsonb_build_object('success',true,'status',case when p_approve then 'approved' else 'rejected' end,
  'user_id',v_app.user_id,'department',case when p_approve then v_app.requested_department else null end);
end;
$$;

-- These exposed RPCs run as the caller and delegate only to tightly scoped private helpers.
create or replace function public.xh_submit_official_account_application(
 p_department text, p_reason text
) returns jsonb
language sql
security invoker
set search_path=''
as $$ select private.xh_submit_official_account_application(p_department,p_reason) $$;

create or replace function public.xh_review_official_account_application(
 p_application_id uuid, p_approve boolean, p_note text default ''
) returns jsonb
language sql
security invoker
set search_path=''
as $$ select private.xh_review_official_account_application(p_application_id,p_approve,p_note) $$;

revoke all on function private.xh_submit_official_account_application(text,text) from public,anon;
grant execute on function private.xh_submit_official_account_application(text,text) to authenticated;
revoke all on function private.xh_review_official_account_application(uuid,boolean,text) from public,anon;
grant execute on function private.xh_review_official_account_application(uuid,boolean,text) to authenticated;
revoke all on function public.xh_submit_official_account_application(text,text) from public,anon;
grant execute on function public.xh_submit_official_account_application(text,text) to authenticated;
revoke all on function public.xh_review_official_account_application(uuid,boolean,text) from public,anon;
grant execute on function public.xh_review_official_account_application(uuid,boolean,text) to authenticated;
