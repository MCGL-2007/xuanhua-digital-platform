create or replace function private.guard_profile_updates()
returns trigger language plpgsql security invoker
set search_path = pg_catalog, public, private
as $$
begin
  if not private.is_superadmin() then
    if new.id is distinct from old.id
       or new.username is distinct from old.username
       or new.role is distinct from old.role
       or new.department is distinct from old.department
       or new.active is distinct from old.active
       or new.created_at is distinct from old.created_at then
      raise exception 'Only the superadmin may change account identity, role, department, or active status';
    end if;
  end if;
  return new;
end;
$$;
drop trigger if exists guard_profile_updates on public.profiles;
create trigger guard_profile_updates before update on public.profiles for each row execute function private.guard_profile_updates();
drop policy if exists "profiles self update display name" on public.profiles;
create policy "profiles self update display name" on public.profiles for update to authenticated
using (id = (select auth.uid())) with check (id = (select auth.uid()));
