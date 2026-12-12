create table if not exists public.governance_tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(btrim(title)) between 3 and 160),
  description text not null default '',
  assigned_department text not null,
  assigned_to uuid references public.profiles(id) on delete set null,
  priority text not null default 'normal' check (priority in ('low','normal','high','urgent')),
  due_at timestamptz,
  source_meeting_id uuid references public.xh_meetings(id) on delete set null,
  source_reference text not null default '',
  status text not null default 'draft' check (status in ('draft','issued','accepted','in_progress','submitted_for_review','returned','completed','cancelled')),
  progress integer not null default 0 check (progress between 0 and 100),
  progress_note text not null default '',
  review_note text not null default '',
  created_by uuid not null references public.profiles(id),
  issued_by uuid references public.profiles(id) on delete set null,
  issued_at timestamptz,
  accepted_at timestamptz,
  submitted_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.governance_tasks enable row level security;

create index if not exists governance_tasks_status_due_idx
  on public.governance_tasks(status, due_at);
create index if not exists governance_tasks_department_status_idx
  on public.governance_tasks(assigned_department, status);
create index if not exists governance_tasks_created_by_idx
  on public.governance_tasks(created_by);

grant select, insert, update on public.governance_tasks to authenticated;
grant all on public.governance_tasks to service_role;

drop policy if exists governance_tasks_read_scoped on public.governance_tasks;
create policy governance_tasks_read_scoped on public.governance_tasks
for select to authenticated
using (
  (select private.is_superadmin())
  or (select private.can_manage('governance_tasks','read'))
  or assigned_to = (select auth.uid())
  or exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.active = true
      and p.role = 'official'
      and p.department = governance_tasks.assigned_department
      and governance_tasks.assigned_to is null
  )
);

drop policy if exists governance_tasks_create_scoped on public.governance_tasks;
create policy governance_tasks_create_scoped on public.governance_tasks
for insert to authenticated
with check (
  created_by = (select auth.uid())
  and status = 'draft'
  and ((select private.is_superadmin()) or (select private.can_manage('governance_tasks','create')))
);

drop policy if exists governance_tasks_update_scoped on public.governance_tasks;
create policy governance_tasks_update_scoped on public.governance_tasks
for update to authenticated
using (
  (select private.is_superadmin())
  or (select private.can_manage('governance_tasks','update'))
  or assigned_to = (select auth.uid())
  or exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.active = true
      and p.role = 'official'
      and p.department = governance_tasks.assigned_department
      and governance_tasks.assigned_to is null
  )
)
with check (
  (select private.is_superadmin())
  or (select private.can_manage('governance_tasks','update'))
  or assigned_to = (select auth.uid())
  or exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.active = true
      and p.role = 'official'
      and p.department = governance_tasks.assigned_department
      and governance_tasks.assigned_to is null
  )
);

create or replace function private.enforce_governance_task_workflow()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_uid uuid := auth.uid();
  v_manager boolean;
  v_assignee boolean;
begin
  if v_uid is null then
    return new;
  end if;

  v_manager := private.is_superadmin() or private.can_manage('governance_tasks','update');
  v_assignee := exists (
    select 1 from public.profiles p
    where p.id = v_uid and p.active = true and p.role = 'official'
      and (
        p.id = new.assigned_to
        or (new.assigned_to is null and p.department = new.assigned_department)
      )
  );

  if tg_op = 'INSERT' then
    if new.created_by is distinct from v_uid then
      raise exception 'Task creator must match the authenticated account';
    end if;
    if new.status <> 'draft' then
      raise exception 'A new governance task must begin as a draft';
    end if;
    if not (private.is_superadmin() or private.can_manage('governance_tasks','create')) then
      raise exception 'Governance task creation permission is required';
    end if;
    if new.assigned_to is not null and not exists (
      select 1 from public.profiles p
      where p.id = new.assigned_to and p.active = true and p.role = 'official'
        and p.department = new.assigned_department
    ) then
      raise exception 'The assigned official must be active and belong to the selected department';
    end if;
    new.progress := 0;
    new.progress_note := '';
    new.review_note := '';
    new.issued_by := null;
    new.issued_at := null;
    new.accepted_at := null;
    new.submitted_at := null;
    new.completed_at := null;
    insert into public.audit_logs(actor_id,action,module,record_id,detail)
    values (v_uid,'governance_task.created','governance_tasks',new.id::text,
      pg_catalog.jsonb_build_object('title',new.title,'department',new.assigned_department,'status','draft'));
    return new;
  end if;

  if new.id is distinct from old.id
     or new.created_by is distinct from old.created_by
     or new.created_at is distinct from old.created_at then
    raise exception 'Governance task identity and creator fields are immutable';
  end if;

  if new.status is distinct from old.status then
    if old.status = 'draft' and new.status in ('issued','cancelled') then
      if not v_manager then raise exception 'Only an authorized manager may issue or cancel a draft task'; end if;
      if new.status = 'issued' then
        if length(btrim(new.assigned_department)) = 0
          or not exists(select 1 from public.institutions i where i.active=true and i.category='department' and i.name=new.assigned_department) then
          raise exception 'Select an active department from the official institution directory';
        end if;
        if new.assigned_to is not null and not exists (
          select 1 from public.profiles p
          where p.id = new.assigned_to and p.active=true and p.role='official'
            and p.department=new.assigned_department
        ) then raise exception 'Assigned official does not belong to the selected department'; end if;
        new.issued_by := v_uid;
        new.issued_at := pg_catalog.now();
      end if;
    elsif old.status = 'issued' and new.status = 'accepted' then
      if not v_assignee then raise exception 'Only the assigned department may accept this task'; end if;
      new.accepted_at := pg_catalog.now();
    elsif old.status = 'accepted' and new.status = 'in_progress' then
      if not v_assignee then raise exception 'Only the assigned department may start this task'; end if;
    elsif old.status = 'in_progress' and new.status = 'submitted_for_review' then
      if not v_assignee then raise exception 'Only the assigned department may submit this task for review'; end if;
      if new.progress < 100 or length(btrim(new.progress_note)) < 10 then
        raise exception 'Before submission, progress must be 100 and the completion report must contain at least 10 characters';
      end if;
      new.submitted_at := pg_catalog.now();
    elsif old.status = 'returned' and new.status = 'in_progress' then
      if not v_assignee then raise exception 'Only the assigned department may resume a returned task'; end if;
    elsif old.status = 'submitted_for_review' and new.status in ('completed','returned') then
      if not v_manager then raise exception 'Only an authorized manager may review task completion'; end if;
      if length(btrim(new.review_note)) < 10 then
        raise exception 'Task review requires at least 10 characters of written reasons';
      end if;
      if new.status = 'completed' then
        new.completed_at := pg_catalog.now();
      end if;
    elsif old.status in ('issued','accepted','in_progress','returned') and new.status = 'cancelled' then
      if not v_manager then raise exception 'Only an authorized manager may cancel an active task'; end if;
    else
      raise exception 'Invalid governance task transition: % -> %',old.status,new.status;
    end if;

    if new.status not in ('completed','returned') then
      new.review_note := old.review_note;
    end if;

    insert into public.audit_logs(actor_id,action,module,record_id,detail)
    values (v_uid,'governance_task.workflow.transition','governance_tasks',new.id::text,
      pg_catalog.jsonb_build_object('from',old.status,'to',new.status,
        'review_note',case when new.status in ('completed','returned') then new.review_note else null end,
        'progress',new.progress));
    if new.status in ('issued','returned') then
      insert into public.user_notifications(user_id,title,body,category,source_id)
      select p.id,
        case when new.status='issued' then '收到新的政务任务' else '政务任务退回补充' end,
        new.title || case when new.due_at is null then '' else ' · 办理期限：' || pg_catalog.to_char(new.due_at,'YYYY-MM-DD HH24:MI') end,
        'task',new.id
      from public.profiles p
      where p.active=true and p.role='official' and p.department=new.assigned_department
        and (new.assigned_to is null or p.id=new.assigned_to);
    elsif new.status='completed' then
      insert into public.user_notifications(user_id,title,body,category,source_id)
      values (new.created_by,'政务任务已办结',new.title,'task',new.id);
    end if;
  else
    if new.issued_by is distinct from old.issued_by
       or new.issued_at is distinct from old.issued_at
       or new.accepted_at is distinct from old.accepted_at
       or new.submitted_at is distinct from old.submitted_at
       or new.completed_at is distinct from old.completed_at
       or new.review_note is distinct from old.review_note then
      raise exception 'Governance task workflow metadata can only change during a valid transition';
    end if;

    if v_manager and old.status='draft' then
      null;
    elsif v_assignee and old.status in ('accepted','in_progress','returned') then
      if new.title is distinct from old.title
         or new.description is distinct from old.description
         or new.assigned_department is distinct from old.assigned_department
         or new.assigned_to is distinct from old.assigned_to
         or new.priority is distinct from old.priority
         or new.due_at is distinct from old.due_at
         or new.source_meeting_id is distinct from old.source_meeting_id
         or new.source_reference is distinct from old.source_reference
         or new.created_by is distinct from old.created_by then
        raise exception 'Assigned departments may update progress only, not task instructions';
      end if;
      if new.progress is distinct from old.progress or new.progress_note is distinct from old.progress_note then
        insert into public.audit_logs(actor_id,action,module,record_id,detail)
        values (v_uid,'governance_task.progress.updated','governance_tasks',new.id::text,
          pg_catalog.jsonb_build_object('progress',new.progress,'progress_note',new.progress_note));
      end if;
    else
      raise exception 'You are not authorized to update this governance task';
    end if;
  end if;

  new.updated_at := pg_catalog.now();
  return new;
end;
$function$;

drop trigger if exists governance_tasks_workflow_guard on public.governance_tasks;
create trigger governance_tasks_workflow_guard
before insert or update on public.governance_tasks
for each row execute function private.enforce_governance_task_workflow();

revoke all on function private.enforce_governance_task_workflow() from public, anon, authenticated;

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
  or (module='governance_tasks' and (
    (select private.can_manage('governance_tasks','read'))
    or exists(
      select 1 from public.governance_tasks task
      where task.id::text=audit_logs.record_id
        and (
          task.created_by=(select auth.uid())
          or task.assigned_to=(select auth.uid())
          or exists(select 1 from public.profiles p where p.id=(select auth.uid()) and p.active=true and p.role='official' and p.department=task.assigned_department and task.assigned_to is null)
        )
    )
  ))
);

revoke all on function private.enforce_governance_task_workflow() from public, anon, authenticated;
