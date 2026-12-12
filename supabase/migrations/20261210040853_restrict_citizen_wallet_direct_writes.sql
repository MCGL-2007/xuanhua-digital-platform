-- Restrict citizen and wallet writes to the audited SECURITY DEFINER workflows.
-- Read access remains row-scoped through the existing RLS policies.

drop policy if exists "citizen applications admin update" on public.citizen_applications;

revoke all privileges on table public.citizen_applications from anon;
revoke update, delete on table public.citizen_applications from authenticated;

revoke all privileges on table public.citizen_registry from anon;
revoke insert, update, delete on table public.citizen_registry from authenticated;

revoke all privileges on table public.wallet_accounts from anon;
revoke insert, update, delete on table public.wallet_accounts from authenticated;

revoke all privileges on table public.wallet_transactions from anon;
revoke insert, update, delete on table public.wallet_transactions from authenticated;

drop policy if exists "wallet own or admin read" on public.wallet_accounts;
create policy "wallet own or active admin read"
on public.wallet_accounts
for select
to authenticated
using (
  user_id = (select auth.uid())
  or exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.role = 'superadmin'::public.account_role
      and p.active
  )
);

drop policy if exists "wallet transactions own or admin read" on public.wallet_transactions;
create policy "wallet transactions own or active admin read"
on public.wallet_transactions
for select
to authenticated
using (
  user_id = (select auth.uid())
  or exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.role = 'superadmin'::public.account_role
      and p.active
  )
);
