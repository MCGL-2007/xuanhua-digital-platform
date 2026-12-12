alter table public.xh_meetings
  drop constraint if exists xh_meetings_status_check;
alter table public.xh_meetings
  add constraint xh_meetings_status_check
  check (status = any (array['scheduled'::text, 'held'::text, 'cancelled'::text]));

drop index if exists public.xh_meetings_owner_status_idx;
create index if not exists xh_meetings_reviewed_by_idx
  on public.xh_meetings (reviewed_by);

create or replace function private.enforce_xh_meeting_workflow()
returns trigger
language plpgsql
set search_path = pg_catalog, public, private
as $function$
declare
  v_uid uuid := auth.uid();
  v_manager boolean;
  v_creator boolean;
begin
  if v_uid is null then return new; end if;

  if tg_op = 'INSERT' then
    if new.created_by is distinct from v_uid then raise exception 'Meeting creator must match the authenticated account'; end if;
    if new.workflow_status <> 'draft' then raise exception 'A new meeting must begin as a draft'; end if;
    if not (private.is_superadmin() or private.can_manage('meetings','create')) then raise exception 'Meeting creation permission is required'; end if;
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

  if new.id is distinct from old.id or new.created_by is distinct from old.created_by or new.created_at is distinct from old.created_at then
    raise exception 'Meeting identity and creator fields are immutable';
  end if;

  v_manager := private.is_superadmin() or private.can_manage('meetings','update');
  v_creator := new.created_by = v_uid and (private.is_superadmin() or private.can_manage('meetings','create'));

  if new.status is distinct from old.status and new.workflow_status is not distinct from old.workflow_status then
    raise exception 'Change meeting workflow_status instead of editing legacy status';
  end if;

  if not v_manager then
    if not v_creator then raise exception 'Meeting management permission is required'; end if;
    if old.workflow_status not in ('draft','rejected') or new.workflow_status not in ('draft','pending_review') then
      raise exception 'Meeting creators may only edit drafts, return rejected meetings to draft, or submit drafts for review';
    end if;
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
    ) then raise exception 'Invalid meeting workflow transition: % -> %', old.workflow_status, new.workflow_status; end if;

    if new.workflow_status in ('approved','rejected') then
      if not v_manager then raise exception 'Only an authorized meeting reviewer may approve or reject a meeting'; end if;
      if length(btrim(coalesce(new.review_note,''))) < 10 then raise exception 'Meeting approval or return requires at least 10 characters of written reasons'; end if;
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
      if not v_manager then raise exception 'Only an authorized meeting manager may issue a meeting notice'; end if;
      new.notice_issued_at := now();
    elsif new.workflow_status = 'in_progress' then
      if not v_manager then raise exception 'Only an authorized meeting manager may start the meeting'; end if;
      new.started_at := now();
    elsif new.workflow_status = 'awaiting_minutes' then
      if not v_manager then raise exception 'Only an authorized meeting manager may close the live meeting'; end if;
      new.ended_at := now();
    elsif new.workflow_status = 'completed' then
      if not v_manager then raise exception 'Only an authorized meeting manager may complete the meeting'; end if;
      if not exists (select 1 from public.xh_meeting_minutes m where m.meeting_id = old.id) then
        raise exception 'A meeting cannot be completed before at least one set of minutes is recorded';
      end if;
      new.completed_at := now();
    elsif new.workflow_status = 'cancelled' and not v_manager then
      raise exception 'Only an authorized meeting manager may cancel a meeting';
    end if;

    insert into public.audit_logs (actor_id, action, module, record_id, detail)
    values (v_uid, 'meeting.workflow.transition', 'meetings', new.id::text,
      jsonb_build_object('from',old.workflow_status,'to',new.workflow_status,
        'review_note',case when new.workflow_status in ('approved','rejected') then new.review_note else null end));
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
       new.title is distinct from old.title or new.meeting_type is distinct from old.meeting_type
       or new.starts_at is distinct from old.starts_at or new.place is distinct from old.place
       or new.agenda is distinct from old.agenda or new.attendees is distinct from old.attendees) then
      raise exception 'Meeting details are locked after submission for review';
    end if;
  end if;

  if new.workflow_status = 'cancelled' then new.status := 'cancelled';
  elsif new.workflow_status in ('awaiting_minutes','completed') then new.status := 'held';
  else new.status := 'scheduled';
  end if;
  new.updated_at := now();
  return new;
end;
$function$;

drop trigger if exists xh_meetings_workflow_guard on public.xh_meetings;
create trigger xh_meetings_workflow_guard
before insert or update on public.xh_meetings
for each row execute function private.enforce_xh_meeting_workflow();

drop policy if exists xh_meetings_authorized_update on public.xh_meetings;
create policy xh_meetings_authorized_update on public.xh_meetings
for update to authenticated
using (
  (select private.is_superadmin())
  or (select private.can_manage('meetings','update'))
  or (created_by=(select auth.uid()) and workflow_status in ('draft','rejected') and (select private.can_manage('meetings','create')))
)
with check (
  (select private.is_superadmin())
  or (select private.can_manage('meetings','update'))
  or (created_by=(select auth.uid()) and workflow_status in ('draft','pending_review') and (select private.can_manage('meetings','create')))
);

drop policy if exists "audit admin read" on public.audit_logs;
drop policy if exists "parliament participants read related audit events" on public.audit_logs;
drop policy if exists "meeting participants read related audit events" on public.audit_logs;
drop policy if exists "audit logs scoped read" on public.audit_logs;
create policy "audit logs scoped read" on public.audit_logs
for select to authenticated
using (
  (select private.is_superadmin())
  or (module='parliament' and (
    (select private.can_manage('parliament','read'))
    or exists(select 1 from public.parliament_items item where item.id::text=audit_logs.record_id and item.submitted_by=(select auth.uid()))
  ))
  or (module='meetings' and (
    (select private.can_manage('meetings','read'))
    or exists(select 1 from public.xh_meetings meeting where meeting.id::text=audit_logs.record_id and meeting.created_by=(select auth.uid()))
  ))
);

revoke all on function private.enforce_xh_meeting_workflow() from public, anon, authenticated;
