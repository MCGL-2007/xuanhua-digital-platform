drop policy if exists "profiles superadmin update" on public.profiles;
create policy "profiles superadmin update" on public.profiles for update to authenticated
using ((select private.is_superadmin()))
with check ((select private.is_superadmin()));
