-- Bound treasury adjustments at the database boundary, not only in the UI.
-- The wallet is a simulated in-platform ledger and each operation is capped at 100,000,000 XHC.
create or replace function public.xh_wallet_adjust(p_user_id uuid,p_delta bigint,p_memo text)
returns jsonb
language plpgsql
security definer
set search_path=''
as $$
declare
 v_actor uuid:=auth.uid();
 v_balance bigint;
begin
 if v_actor is null or not exists(
  select 1 from public.profiles p
  where p.id=v_actor and p.role='superadmin' and p.active
 ) then
  raise exception '仅总管理员可以办理国库发放或扣减';
 end if;

 if p_user_id is null
    or p_delta is null
    or p_delta=0
    or p_delta>100000000
    or p_delta < -100000000
    or length(trim(coalesce(p_memo,''))) not between 1 and 200 then
  raise exception '参数无效：单笔金额须为1至100,000,000 XHC，且必须填写操作依据';
 end if;

 if not exists(
  select 1 from public.citizen_registry c
  where c.user_id=p_user_id and c.status='active'
 ) then
  raise exception '目标账户尚无有效公民证';
 end if;

 insert into public.wallet_accounts(user_id)
 values(p_user_id)
 on conflict(user_id) do nothing;

 select balance into v_balance
 from public.wallet_accounts
 where user_id=p_user_id
 for update;

 if v_balance+p_delta<0 then
  raise exception '余额不足，不能扣减';
 end if;

 update public.wallet_accounts
 set balance=balance+p_delta,updated_at=now()
 where user_id=p_user_id
 returning balance into v_balance;

 insert into public.wallet_transactions(
  user_id,delta,balance_after,transaction_type,memo,operator_id
 )
 values(
  p_user_id,p_delta,v_balance,
  case when p_delta>0 then 'treasury_issue' else 'treasury_deduct' end,
  left(trim(p_memo),200),v_actor
 );

 return jsonb_build_object('success',true,'balance',v_balance);
end;
$$;

revoke all on function public.xh_wallet_adjust(uuid,bigint,text) from public,anon;
grant execute on function public.xh_wallet_adjust(uuid,bigint,text) to authenticated;
