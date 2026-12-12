-- Prevent self-service privilege escalation through public.profiles.
-- Users may edit their own public profile fields, but only the existing superadmin
-- may change account role, activation state, department assignment, or username.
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
  ) and not private.is_superadmin() then
    raise exception '账户角色、启用状态、所属部门及用户名只能由总管理员修改'
      using errcode = '42501';
  end if;
  return new;
end;
$$;

revoke all on function private.xh_guard_profile_privilege_fields() from public, anon, authenticated;

drop trigger if exists xh_profiles_guard_privilege_fields on public.profiles;
create trigger xh_profiles_guard_privilege_fields
before update on public.profiles
for each row
execute function private.xh_guard_profile_privilege_fields();
