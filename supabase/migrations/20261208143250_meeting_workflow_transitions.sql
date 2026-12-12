alter table public.xh_meetings
  add column if not exists decision_text text not null default '';

alter table public.xh_meetings
  drop constraint if exists xh_meetings_status_check;

alter table public.xh_meetings
  add constraint xh_meetings_status_check
  check (status = any (array[
    'draft'::text, 'submitted'::text, 'under_review'::text,
    'approved'::text, 'rejected'::text, 'scheduled'::text,
    'held'::text, 'cancelled'::text, 'archived'::text
  ]));

create index if not exists xh_meetings_owner_status_idx
  on public.xh_meetings (created_by, status, starts_at);

create or replace function private.enforce_meeting_workflow()
returns trigger
language plpgsql
set search_path = public, private, pg_temp
as $$
declare
  v_uid uuid := auth.uid();
  v_manager boolean := coalesce(private.is_superadmin(), false)
    or coalesce(private.can_manage('meetings', 'update'), false);
begin
  if tg_op = 'INSERT' then
    if v_uid is not null then
      if new.created_by is distinct from v_uid then
        raise exception 'Meeting creator must be the authenticated account';
      end if;
      if new.status <> 'draft' then
        raise exception 'New meetings must start as drafts';
      end if;
      if not (coalesce(private.is_superadmin(), false)
        or coalesce(private.can_manage('meetings', 'create'), false)) then
        raise exception 'Meeting creation permission is required';
      end if;
    end if;
    return new;
  end if;

  if new.id is distinct from old.id
    or new.created_by is distinct from old.created_by
    or new.created_at is distinct from old.created_at then
    raise exception 'Meeting identity and creator fields are immutable';
  end if;

  if v_uid is null then
    new.updated_at := now();
    return new;
  end if;

  if v_manager then
    if old.status = 'archived' and new is distinct from old then
      raise exception 'Archived meetings are read-only';
    end if;
    if new.status is distinct from old.status then
      if not (
        (old.status = 'draft' and new.status = 'submitted')
        or (old.status = 'submitted' and new.status = 'under_review')
        or (old.status = 'under_review' and new.status in ('approved', 'rejected'))
        or (old.status = 'approved' and new.status = 'scheduled')
        or (old.status = 'scheduled' and new.status in ('held', 'cancelled'))
        or (old.status in ('held', 'rejected', 'cancelled') and new.status = 'archived')
      ) then
        raise exception 'Invalid meeting workflow transition: % -> %', old.status, new.status;
      end if;
    end if;
  else
    if old.created_by is distinct from v_uid then
      raise exception 'Only the meeting creator or an authorized manager may update this meeting';
    end if;
    if old.status <> 'draft' or new.status not in ('draft', 'submitted') then
      raise exception 'Meeting creators may only edit drafts or submit them for review';
    end if;
    if new.decision_text is distinct from old.decision_text then
      raise exception 'Meeting creators cannot write review decisions';
    end if;
  end if;

  if new.status in ('approved', 'rejected')
    and length(btrim(coalesce(new.decision_text, ''))) < 10 then
    raise exception 'A written meeting decision of at least 10 characters is required';
  end if;

  new.updated_at := now();
  if new.status is distinct from old.status then
    insert into public.audit_logs (actor_id, action, module, record_id, detail)
    values (
      v_uid, 'meeting.workflow.transition', 'meetings', new.id::text,
      jsonb_build_object(
        'from', old.status, 'to', new.status,
        'decision_text', case when new.status in ('approved', 'rejected') then new.decision_text else null end
      )
    );
  end if;
  return new;
end;
$$;

drop trigger if exists xh_meetings_workflow_guard on public.xh_meetings;
create trigger xh_meetings_workflow_guard
before insert or update on public.xh_meetings
for each row execute function private.enforce_meeting_workflow();

drop policy if exists xh_meetings_authorized_update on public.xh_meetings;
create policy xh_meetings_authorized_update
on public.xh_meetings
for update
to authenticated
using (
  (select private.is_superadmin())
  or (select private.can_manage('meetings', 'update'))
  or (created_by = (select auth.uid()) and status = 'draft')
)
with check (
  (select private.is_superadmin())
  or (select private.can_manage('meetings', 'update'))
  or (created_by = (select auth.uid()) and status in ('draft', 'submitted'))
);

drop policy if exists "meeting participants read related audit events" on public.audit_logs;
create policy "meeting participants read related audit events"
on public.audit_logs
for select
to authenticated
using (
  module = 'meetings'
  and (
    (select private.can_manage('meetings', 'read'))
    or exists (
      select 1 from public.xh_meetings meeting
      where meeting.id::text = audit_logs.record_id
        and meeting.created_by = (select auth.uid())
    )
  )
);

revoke all on function private.enforce_meeting_workflow() from public, anon, authenticated;
