-- Allow trusted Supabase service-role operations (for example, the
-- superadmin-only create-official Edge Function) to assign protected profile
-- fields. Ordinary authenticated users still require superadmin authority.
create or replace function private.xh_guard_profile_privilege_fields()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $$
begin
  if (
    new.role is distinct from old.role
    or new.active is distinct from old.active
    or new.department is distinct from old.department
    or new.username is distinct from old.username
  )
  and not private.is_superadmin()
  and coalesce(auth.role(), '') <> 'service_role'
  then
    raise exception '账户角色、启用状态、所属部门及用户名只能由总管理员修改'
      using errcode = '42501';
  end if;
  return new;
end;
$$;
