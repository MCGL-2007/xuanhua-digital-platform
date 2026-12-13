-- Keep privileged citizen-review and treasury operations behind private helpers.
-- Exposed RPCs run as SECURITY INVOKER and delegate only to authenticated private helpers.
create or replace function private.xh_review_citizen_application(
 p_application_id uuid, p_approve boolean, p_note text default ''
) returns jsonb
language plpgsql
security definer
set search_path=''
as $$
declare v_actor uuid := auth.uid(); v_app public.citizen_applications%rowtype; v_no text;
begin
 if v_actor is null or not exists(select 1 from public.profiles p where p.id=v_actor and p.role='superadmin' and p.active) then
  raise exception '仅总管理员可以审核入籍申请';
 end if;
 select * into v_app from public.citizen_applications where id=p_application_id for update;
 if not found then raise exception '申请不存在'; end if;
 if v_app.status <> 'pending' then raise exception '该申请已处理'; end if;
 if p_approve then
  v_no := 'XH-' || to_char(now(),'YYMM') || '-' || lpad(nextval('public.xh_citizen_number_seq')::text,6,'0');
  insert into public.citizen_registry(user_id,citizen_number,legal_name,region,issued_by)
  values(v_app.user_id,v_no,v_app.legal_name,v_app.region,v_actor)
  on conflict(user_id) do nothing;
  update public.citizen_applications set status='approved',review_note=left(coalesce(p_note,''),500),reviewed_by=v_actor,reviewed_at=now(),updated_at=now() where id=p_application_id;
  insert into public.wallet_accounts(user_id) values(v_app.user_id) on conflict(user_id) do nothing;
 else
  update public.citizen_applications set status='rejected',review_note=left(coalesce(p_note,''),500),reviewed_by=v_actor,reviewed_at=now(),updated_at=now() where id=p_application_id;
 end if;
 return jsonb_build_object('success',true,'status',case when p_approve then 'approved' else 'rejected' end);
end;
$$;

create or replace function public.xh_review_citizen_application(
 p_application_id uuid, p_approve boolean, p_note text default ''
) returns jsonb
language sql
security invoker
set search_path=''
as $$ select private.xh_review_citizen_application(p_application_id,p_approve,p_note) $$;

revoke all on function private.xh_review_citizen_application(uuid,boolean,text) from public,anon;
grant execute on function private.xh_review_citizen_application(uuid,boolean,text) to authenticated;
revoke all on function public.xh_review_citizen_application(uuid,boolean,text) from public,anon;
grant execute on function public.xh_review_citizen_application(uuid,boolean,text) to authenticated;

create or replace function private.xh_wallet_adjust(
 p_user_id uuid, p_delta bigint, p_memo text
) returns jsonb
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

create or replace function public.xh_wallet_adjust(
 p_user_id uuid, p_delta bigint, p_memo text
) returns jsonb
language sql
security invoker
set search_path=''
as $$ select private.xh_wallet_adjust(p_user_id,p_delta,p_memo) $$;

revoke all on function private.xh_wallet_adjust(uuid,bigint,text) from public,anon;
grant execute on function private.xh_wallet_adjust(uuid,bigint,text) to authenticated;
revoke all on function public.xh_wallet_adjust(uuid,bigint,text) from public,anon;
grant execute on function public.xh_wallet_adjust(uuid,bigint,text) to authenticated;
