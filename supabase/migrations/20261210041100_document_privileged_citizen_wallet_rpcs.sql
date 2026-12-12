-- Explicitly document the intended execution boundary for privileged citizen RPCs.
-- SECURITY DEFINER is required because authenticated clients cannot directly write
-- citizen registry or wallet tables. Both functions enforce an active superadmin
-- identity and pin search_path to an empty value.

revoke all on function public.xh_review_citizen_application(uuid, boolean, text) from public, anon;
grant execute on function public.xh_review_citizen_application(uuid, boolean, text) to authenticated;

revoke all on function public.xh_wallet_adjust(uuid, bigint, text) from public, anon;
grant execute on function public.xh_wallet_adjust(uuid, bigint, text) to authenticated;

comment on function public.xh_review_citizen_application(uuid, boolean, text) is
'Privileged citizen application review RPC. SECURITY DEFINER is intentional: authenticated clients have no direct write privileges on citizen registry or wallet tables. Requires auth.uid() to belong to an active superadmin profile and uses an empty search_path.';

comment on function public.xh_wallet_adjust(uuid, bigint, text) is
'Privileged simulated treasury adjustment RPC. SECURITY DEFINER is intentional: authenticated clients have no direct write privileges on wallet tables. Requires auth.uid() to belong to an active superadmin profile and uses an empty search_path.';
