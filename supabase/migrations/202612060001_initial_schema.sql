-- Xuanhua Digital Platform: Supabase initial schema
-- Apply in Supabase SQL Editor. Never expose service_role keys in the Android app.
create extension if not exists pgcrypto;

create type public.account_role as enum ('superadmin','official','citizen');
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null,
  display_name text not null,
  role public.account_role not null default 'citizen',
  department text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table public.role_scopes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  module text not null,
  can_read boolean not null default true,
  can_create boolean not null default false,
  can_update boolean not null default false,
  can_delete boolean not null default false,
  unique(user_id,module)
);
create table public.institutions (
  id uuid primary key default gen_random_uuid(),
  parent_id uuid references public.institutions(id) on delete set null,
  category text not null,
  name text not null,
  level integer not null default 1,
  nature text,
  responsibilities text not null default '',
  composition text not null default '',
  display_order integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.documents (
  id uuid primary key default gen_random_uuid(),
  module text not null check(module in ('notices','laws','election')),
  title text not null,
  body text not null,
  status text not null default 'draft' check(status in ('draft','published','archived')),
  created_by uuid references public.profiles(id),
  updated_by uuid references public.profiles(id),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  category text not null,
  content text not null,
  status text not null default 'submitted' check(status in ('submitted','processing','replied','closed')),
  response text,
  handled_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.file_records (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references public.profiles(id) on delete set null,
  object_path text not null unique,
  file_name text not null,
  mime_type text,
  size_bytes bigint not null default 0,
  visibility text not null default 'private' check(visibility in ('private','official','public')),
  created_at timestamptz not null default now()
);
create table public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  module text,
  record_id text,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create or replace function public.current_role()
returns public.account_role language sql stable security definer
set search_path=public as $$
 select role from public.profiles where id=auth.uid() and active=true
$$;
create or replace function public.is_superadmin()
returns boolean language sql stable security definer
set search_path=public as $
 select coalesce(public.current_role()='superadmin',false)
$;

-- Database-level invariant: at most one active superadmin account.
create or replace function public.enforce_single_superadmin()
returns trigger language plpgsql security definer
set search_path=public as $
begin
 if new.role='superadmin' and (tg_op='INSERT' or old.role is distinct from 'superadmin') then
   if exists(select 1 from public.profiles p where p.role='superadmin' and p.id is distinct from new.id) then
     raise exception 'Only one superadmin account is permitted';
   end if;
 end if;
 return new;
end;
$;
create trigger profiles_single_superadmin
before insert or update of role on public.profiles
for each row execute function public.enforce_single_superadmin();
create or replace function public.can_manage(p_module text,p_action text)
returns boolean language sql stable security definer
set search_path=public as $$
 select public.is_superadmin() or exists (
   select 1 from public.role_scopes s join public.profiles p on p.id=s.user_id
   where s.user_id=auth.uid() and p.active=true and
   (s.module=p_module or s.module='*') and
   case p_action when 'read' then s.can_read when 'create' then s.can_create
   when 'update' then s.can_update when 'delete' then s.can_delete else false end
 )
$$;

alter table public.profiles enable row level security;
alter table public.role_scopes enable row level security;
alter table public.institutions enable row level security;
alter table public.documents enable row level security;
alter table public.feedback enable row level security;
alter table public.file_records enable row level security;
alter table public.audit_logs enable row level security;

create policy "profiles self or admin read" on public.profiles for select to authenticated
using (id=auth.uid() or public.is_superadmin());
create policy "profiles admin update" on public.profiles for update to authenticated
using (public.is_superadmin()) with check (public.is_superadmin());
create policy "scopes admin only" on public.role_scopes for all to authenticated
using (public.is_superadmin()) with check (public.is_superadmin());
create policy "institutions public read" on public.institutions for select
using (active=true);
create policy "institutions authorized insert" on public.institutions for insert to authenticated
with check (public.can_manage('institutions','create'));
create policy "institutions authorized update" on public.institutions for update to authenticated
using (public.can_manage('institutions','update')) with check (public.can_manage('institutions','update'));
create policy "institutions authorized delete" on public.institutions for delete to authenticated
using (public.can_manage('institutions','delete'));
create policy "published docs public read" on public.documents for select
using (status='published' or auth.uid()=created_by or public.can_manage(module,'read'));
create policy "docs authorized insert" on public.documents for insert to authenticated
with check (public.can_manage(module,'create') and created_by=auth.uid());
create policy "docs authorized update" on public.documents for update to authenticated
using (public.can_manage(module,'update')) with check (public.can_manage(module,'update'));
create policy "docs authorized delete" on public.documents for delete to authenticated
using (public.can_manage(module,'delete'));
create policy "feedback owner/admin read" on public.feedback for select to authenticated
using (user_id=auth.uid() or public.is_superadmin() or public.can_manage('feedback','read'));
create policy "feedback authenticated submit" on public.feedback for insert to authenticated
with check (user_id=auth.uid());
create policy "feedback authorized handling" on public.feedback for update to authenticated
using (public.is_superadmin() or public.can_manage('feedback','update'))
with check (public.is_superadmin() or public.can_manage('feedback','update'));
create policy "file owner/admin read" on public.file_records for select to authenticated
using (owner_id=auth.uid() or public.is_superadmin() or public.can_manage('files','read'));
create policy "file authorized insert" on public.file_records for insert to authenticated
with check (owner_id=auth.uid() or public.is_superadmin() or public.can_manage('files','create'));
create policy "file authorized delete" on public.file_records for delete to authenticated
using (public.is_superadmin() or public.can_manage('files','delete'));
create policy "audit admin read" on public.audit_logs for select to authenticated
using (public.is_superadmin());
create policy "audit authenticated insert" on public.audit_logs for insert to authenticated
with check (actor_id=auth.uid());

-- Bootstrap the ONE superadmin manually after creating the first Auth user:
-- update public.profiles set role='superadmin' where id='<auth-user-uuid>';
-- Do not add a public signup path that can assign this role.
