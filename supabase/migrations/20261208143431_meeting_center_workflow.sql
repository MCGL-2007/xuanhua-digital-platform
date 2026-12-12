-- National meeting center: enforce a complete, sequential meeting workflow.
alter table public.xh_meetings
  add column if not exists workflow_status text not null default 'draft',
  add column if not exists review_note text not null default '',
  add column if not exists reviewed_by uuid references public.profiles(id) on delete set null,
  add column if not exists reviewed_at timestamptz,
  add column if not exists notice_issued_at timestamptz,
  add column if not exists started_at timestamptz,
  add column if not exists ended_at timestamptz,
  add column if not exists completed_at timestamptz;

alter table public.xh_meetings
  add constraint xh_meetings_workflow_status_check
  check (workflow_status = any (array[
    'draft','pending_review','approved','rejected','notice_issued',
    'in_progress','awaiting_minutes','completed','cancelled'
  ]));

create index if not exists xh_meetings_workflow_status_starts_at_idx
  on public.xh_meetings (workflow_status, starts_at);

comment on column public.xh_meetings.workflow_status is
  '国家会议办理阶段：草案、送审、批准、退回、通知、召开、待纪要、归档或取消。';
comment on column public.xh_meetings.review_note is
  '会议审核意见；批准或退回时须填写不少于10个字符的书面意见。';

create or replace function private.enforce_xh_meeting_workflow()
returns trigger
language plpgsql
set search_path = pg_catalog, public, private
as $$
declare
  v_uid uuid := auth.uid();
  v_manager boolean;
begin
  -- Trusted server-side maintenance may bypass the user workflow guard.
  if v_uid is null then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.created_by is distinct from v_uid then
      raise exception 'Meeting creator must match the authenticated account';
    end if;
    if new.workflow_status <> 'draft' then
      raise exception 'A new meeting must begin as a draft';
    end if;
    if not (private.is_superadmin() or private.can_manage('meetings','create')) then
      raise exception 'Meeting creation permission is required';
    end if;
    new.status := 'scheduled';
    new.review_note := '';
    new.reviewed_by := null;
    new.reviewed_at := null;
    new.notice_issued_at := null;
    new.started_at := null;
    new.ended_at := null;
    new.completed_at := null;
    return new;
  end if;

  v_manager := private.is_superadmin() or private.can_manage('meetings','update');
  if not v_manager then
    raise exception 'Meeting management permission is required';
  end if;

  if new.id is distinct from old.id
     or new.created_by is distinct from old.created_by
     or new.created_at is distinct from old.created_at then
    raise exception 'Meeting identity and creator fields are immutable';
  end if;

  if new.status is distinct from old.status
     and new.workflow_status is not distinct from old.workflow_status then
    raise exception 'Change meeting workflow_status instead of editing legacy status';
  end if;

  if new.workflow_status is distinct from old.workflow_status then
    if not (
      (old.workflow_status = 'draft' and new.workflow_status = 'pending_review')
      or (old.workflow_status = 'pending_review' and new.workflow_status in ('approved','rejected','cancelled'))
      or (old.workflow_status = 'rejected' and new.workflow_status = 'draft')
      or (old.workflow_status = 'approved' and new.workflow_status in ('notice_issued','cancelled'))
      or (old.workflow_status = 'notice_issued' and new.workflow_status in ('in_progress','cancelled'))
      or (old.workflow_status = 'in_progress' and new.workflow_status = 'awaiting_minutes')
      or (old.workflow_status = 'awaiting_minutes' and new.workflow_status in ('completed','cancelled'))
    ) then
      raise exception 'Invalid meeting workflow transition: % -> %', old.workflow_status, new.workflow_status;
    end if;

    if new.workflow_status in ('approved','rejected') then
      if length(btrim(coalesce(new.review_note,''))) < 10 then
        raise exception 'Meeting approval or return requires at least 10 characters of written reasons';
      end if;
      new.reviewed_by := v_uid;
      new.reviewed_at := now();
    end if;

    if new.workflow_status not in ('approved','rejected','draft') then
      new.review_note := old.review_note;
      new.reviewed_by := old.reviewed_by;
      new.reviewed_at := old.reviewed_at;
    end if;
    if new.workflow_status <> 'notice_issued' then new.notice_issued_at := old.notice_issued_at; end if;
    if new.workflow_status <> 'in_progress' then new.started_at := old.started_at; end if;
    if new.workflow_status <> 'awaiting_minutes' then new.ended_at := old.ended_at; end if;
    if new.workflow_status <> 'completed' then new.completed_at := old.completed_at; end if;

    if new.workflow_status = 'draft' then
      new.review_note := '';
      new.reviewed_by := null;
      new.reviewed_at := null;
    elsif new.workflow_status = 'notice_issued' then
      new.notice_issued_at := now();
    elsif new.workflow_status = 'in_progress' then
      new.started_at := now();
    elsif new.workflow_status = 'awaiting_minutes' then
      new.ended_at := now();
    elsif new.workflow_status = 'completed' then
      if not exists (
        select 1 from public.xh_meeting_minutes m where m.meeting_id = old.id
      ) then
        raise exception 'A meeting cannot be archived before at least one set of minutes is recorded';
      end if;
      new.completed_at := now();
    end if;
  else
    if new.review_note is distinct from old.review_note
       or new.reviewed_by is distinct from old.reviewed_by
       or new.reviewed_at is distinct from old.reviewed_at
       or new.notice_issued_at is distinct from old.notice_issued_at
       or new.started_at is distinct from old.started_at
       or new.ended_at is distinct from old.ended_at
       or new.completed_at is distinct from old.completed_at then
      raise exception 'Meeting workflow metadata can only be changed by a valid state transition';
    end if;
    if old.workflow_status not in ('draft','rejected') and (
       new.title is distinct from old.title
       or new.meeting_type is distinct from old.meeting_type
       or new.starts_at is distinct from old.starts_at
       or new.place is distinct from old.place
       or new.agenda is distinct from old.agenda
       or new.attendees is distinct from old.attendees) then
      raise exception 'Meeting details are locked after submission for review';
    end if;
  end if;

  if new.workflow_status = 'cancelled' then
    new.status := 'cancelled';
  elsif new.workflow_status in ('awaiting_minutes','completed') then
    new.status := 'held';
  else
    new.status := 'scheduled';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists xh_meetings_workflow_guard on public.xh_meetings;
create trigger xh_meetings_workflow_guard
before insert or update on public.xh_meetings
for each row execute function private.enforce_xh_meeting_workflow();

create or replace function private.enforce_xh_meeting_minutes_workflow()
returns trigger
language plpgsql
set search_path = pg_catalog, public, private
as $$
declare
  v_uid uuid := auth.uid();
  v_status text;
begin
  if v_uid is null then
    return new;
  end if;
  if new.created_by is distinct from v_uid then
    raise exception 'Minutes author must match the authenticated account';
  end if;
  if not (private.is_superadmin() or private.can_manage('meetings','create')) then
    raise exception 'Meeting minutes submission permission is required';
  end if;
  select workflow_status into v_status
    from public.xh_meetings where id = new.meeting_id;
  if v_status is distinct from 'awaiting_minutes' then
    raise exception 'Minutes may only be submitted after the meeting has ended';
  end if;
  return new;
end;
$$;

drop trigger if exists xh_meeting_minutes_workflow_guard on public.xh_meeting_minutes;
create trigger xh_meeting_minutes_workflow_guard
before insert on public.xh_meeting_minutes
for each row execute function private.enforce_xh_meeting_minutes_workflow();

revoke all on function private.enforce_xh_meeting_workflow() from public, anon, authenticated;
revoke all on function private.enforce_xh_meeting_minutes_workflow() from public, anon, authenticated;
