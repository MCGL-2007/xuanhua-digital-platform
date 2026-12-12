-- Tighten citizen data visibility and serialize duplicate pending applications.
drop policy if exists "citizen applications own read" on public.citizen_applications;
create policy "citizen applications own read" on public.citizen_applications
for select to authenticated
using (
 user_id=(select auth.uid())
 or exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='superadmin' and p.active)
);

drop policy if exists "citizen registry own or admin read" on public.citizen_registry;
create policy "citizen registry own or admin read" on public.citizen_registry
for select to authenticated
using (
 user_id=(select auth.uid())
 or exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='superadmin' and p.active)
);

create or replace function private.prevent_duplicate_pending_citizen_application()
returns trigger language plpgsql security definer set search_path=''
as $$
begin
 perform pg_advisory_xact_lock(hashtextextended(new.user_id::text,0));
 if exists(select 1 from public.citizen_applications a where a.user_id=new.user_id and a.status='pending') then
  raise exception '你已有一份待审核的入籍申请，请勿重复提交';
 end if;
 return new;
end;
$$;
revoke all on function private.prevent_duplicate_pending_citizen_application() from public,anon,authenticated;
drop trigger if exists citizen_application_no_duplicate_pending on public.citizen_applications;
create trigger citizen_application_no_duplicate_pending
before insert on public.citizen_applications
for each row execute function private.prevent_duplicate_pending_citizen_application();
