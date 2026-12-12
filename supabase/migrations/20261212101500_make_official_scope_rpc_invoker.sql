-- Keep official permission replacement atomic while preserving RLS evaluation.
create or replace function public.xh_replace_official_scopes(p_user_id uuid, p_modules text[])
returns jsonb
language plpgsql
security invoker
set search_path=''
as $$
declare
 v_actor uuid := auth.uid();
 v_modules text[] := coalesce(p_modules, array[]::text[]);
begin
 if v_actor is null or not exists (
  select 1 from public.profiles p
  where p.id=v_actor and p.role='superadmin' and p.active
 ) then
  raise exception '仅启用状态的总管理员可以调整官员权限';
 end if;
 if p_user_id is null or not exists (
  select 1 from public.profiles p
  where p.id=p_user_id and p.role='official'
 ) then
  raise exception '目标账户不存在或不是官员账户';
 end if;
 if exists (
  select 1 from unnest(v_modules) as requested(module)
  where requested.module not in (
   'notices','laws','election','institutions','feedback',
   'files','official_docs','parliament','meetings','governance_tasks'
  )
 ) then
  raise exception '权限模块包含不支持的项目';
 end if;
 delete from public.role_scopes where user_id=p_user_id;
 insert into public.role_scopes(user_id,module,can_read,can_create,can_update,can_delete)
 select p_user_id, requested.module, true, true, true, false
 from (select distinct unnest(v_modules) as module) as requested;
 return jsonb_build_object('success',true,'user_id',p_user_id,'modules',v_modules);
end;
$$;
revoke all on function public.xh_replace_official_scopes(uuid,text[]) from public,anon;
grant execute on function public.xh_replace_official_scopes(uuid,text[]) to authenticated;
