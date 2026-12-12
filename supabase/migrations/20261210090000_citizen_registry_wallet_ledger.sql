-- Citizen registry and simulated national wallet ledger.
create sequence if not exists public.xh_citizen_number_seq;
create table if not exists public.citizen_applications (
 id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles(id) on delete cascade,
 legal_name text not null check(length(trim(legal_name)) between 2 and 40),
 region text not null check(length(trim(region)) between 1 and 80),
 statement text not null default '' check(length(statement)<=500),
 status text not null default 'pending' check(status in ('pending','approved','rejected')),
 review_note text not null default '' check(length(review_note)<=500),
 reviewed_by uuid references public.profiles(id), reviewed_at timestamptz,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index if not exists citizen_applications_user_created_idx on public.citizen_applications(user_id,created_at desc);
alter table public.citizen_applications enable row level security;
create policy "citizen applications own read" on public.citizen_applications for select to authenticated using(user_id=(select auth.uid()) or exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role in ('superadmin','official')));
create policy "citizen applications own create" on public.citizen_applications for insert to authenticated with check(user_id=(select auth.uid()) and status='pending' and reviewed_by is null and reviewed_at is null);
create policy "citizen applications admin update" on public.citizen_applications for update to authenticated using(exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='superadmin')) with check(exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='superadmin'));
create table if not exists public.citizen_registry (
 id uuid primary key default gen_random_uuid(), user_id uuid not null unique references public.profiles(id) on delete cascade,
 citizen_number text not null unique, legal_name text not null, region text not null,
 status text not null default 'active' check(status in ('active','suspended','revoked')),
 issued_at timestamptz not null default now(), issued_by uuid references public.profiles(id)
);
alter table public.citizen_registry enable row level security;
create policy "citizen registry own or admin read" on public.citizen_registry for select to authenticated using(user_id=(select auth.uid()) or exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role in ('superadmin','official')));
create table if not exists public.wallet_accounts (
 user_id uuid primary key references public.profiles(id) on delete cascade, balance bigint not null default 0 check(balance>=0),
 currency_code text not null default 'XHC', updated_at timestamptz not null default now()
);
alter table public.wallet_accounts enable row level security;
create policy "wallet own or admin read" on public.wallet_accounts for select to authenticated using(user_id=(select auth.uid()) or exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='superadmin'));
create table if not exists public.wallet_transactions (
 id bigint generated always as identity primary key, user_id uuid not null references public.profiles(id) on delete cascade,
 delta bigint not null check(delta<>0), balance_after bigint not null check(balance_after>=0),
 transaction_type text not null check(transaction_type in ('treasury_issue','treasury_deduct','adjustment')),
 memo text not null check(length(trim(memo)) between 1 and 200), operator_id uuid not null references public.profiles(id),
 created_at timestamptz not null default now()
);
create index if not exists wallet_transactions_user_created_idx on public.wallet_transactions(user_id,created_at desc);
alter table public.wallet_transactions enable row level security;
create policy "wallet transactions own or admin read" on public.wallet_transactions for select to authenticated using(user_id=(select auth.uid()) or exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.role='superadmin'));
create or replace function public.xh_review_citizen_application(p_application_id uuid,p_approve boolean,p_note text default '')
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid(); v_app public.citizen_applications%rowtype; v_no text;
begin
 if v_actor is null or not exists(select 1 from public.profiles p where p.id=v_actor and p.role='superadmin' and p.active) then raise exception '仅总管理员可以审核入籍申请'; end if;
 select * into v_app from public.citizen_applications where id=p_application_id for update;
 if not found then raise exception '申请不存在'; end if;
 if v_app.status<>'pending' then raise exception '该申请已处理'; end if;
 if p_approve then
  v_no:='XH-'||to_char(now(),'YYMM')||'-'||lpad(nextval('public.xh_citizen_number_seq')::text,6,'0');
  insert into public.citizen_registry(user_id,citizen_number,legal_name,region,issued_by) values(v_app.user_id,v_no,v_app.legal_name,v_app.region,v_actor) on conflict(user_id) do nothing;
  update public.citizen_applications set status='approved',review_note=left(coalesce(p_note,''),500),reviewed_by=v_actor,reviewed_at=now(),updated_at=now() where id=p_application_id;
  insert into public.wallet_accounts(user_id) values(v_app.user_id) on conflict(user_id) do nothing;
 else
  update public.citizen_applications set status='rejected',review_note=left(coalesce(p_note,''),500),reviewed_by=v_actor,reviewed_at=now(),updated_at=now() where id=p_application_id;
 end if;
 return jsonb_build_object('success',true,'status',case when p_approve then 'approved' else 'rejected' end);
end; $$;
revoke all on function public.xh_review_citizen_application(uuid,boolean,text) from public,anon;
grant execute on function public.xh_review_citizen_application(uuid,boolean,text) to authenticated;
create or replace function public.xh_wallet_adjust(p_user_id uuid,p_delta bigint,p_memo text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v_actor uuid:=auth.uid(); v_balance bigint;
begin
 if v_actor is null or not exists(select 1 from public.profiles p where p.id=v_actor and p.role='superadmin' and p.active) then raise exception '仅总管理员可以办理国库发放或扣减'; end if;
 if p_user_id is null or p_delta=0 or length(trim(coalesce(p_memo,''))) not between 1 and 200 then raise exception '参数无效'; end if;
 if not exists(select 1 from public.citizen_registry c where c.user_id=p_user_id and c.status='active') then raise exception '目标账户尚无有效公民证'; end if;
 insert into public.wallet_accounts(user_id) values(p_user_id) on conflict(user_id) do nothing;
 select balance into v_balance from public.wallet_accounts where user_id=p_user_id for update;
 if v_balance+p_delta<0 then raise exception '余额不足，不能扣减'; end if;
 update public.wallet_accounts set balance=balance+p_delta,updated_at=now() where user_id=p_user_id returning balance into v_balance;
 insert into public.wallet_transactions(user_id,delta,balance_after,transaction_type,memo,operator_id)
 values(p_user_id,p_delta,v_balance,case when p_delta>0 then 'treasury_issue' else 'treasury_deduct' end,left(trim(p_memo),200),v_actor);
 return jsonb_build_object('success',true,'balance',v_balance);
end; $$;
revoke all on function public.xh_wallet_adjust(uuid,bigint,text) from public,anon;
grant execute on function public.xh_wallet_adjust(uuid,bigint,text) to authenticated;
grant select,insert,update on public.citizen_applications to authenticated;
grant select on public.citizen_registry,public.wallet_accounts,public.wallet_transactions to authenticated;
grant usage,select on sequence public.xh_citizen_number_seq to authenticated;
