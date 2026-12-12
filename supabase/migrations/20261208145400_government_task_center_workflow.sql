create table if not exists public.government_tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null check (length(btrim(title)) between 3 and 180),
  description text not null default '' check (length(description) <= 12000),
  responsible_department text not null check (length(btrim(responsible_department)) between 2 and 120),
  source_document_id uuid references public.documents(id) on delete set null,
  source_parliament_item_id uuid references public.parliament_items(id) on delete set null,
  due_at timestamptz,
  priority text not null default 'normal' check (priority in ('normal','high','urgent')),
  status text not null default 'assigned' check (status in ('assigned','accepted','in_progress','submitted','returned','completed','cancelled')),
  progress integer not null default 0 check (progress between 0 and 100),
  progress_note text not null default '' check (length(progress_note) <= 4000),
  return_note text not null default '' check (length(return_note) <= 2000),
  completion_note text not null default '' check (length(completion_note) <= 4000),
  created_by uuid not null references public.profiles(id) on delete restrict,
  updated_by uuid references public.profiles(id) on delete set null,
  accepted_at timestamptz,
  started_at timestamptz,
  submitted_at timestamptz,
  returned_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint government_tasks_single_source check (
    source_document_id is null or source_parliament_item_id is null
  )
);

create index if not exists government_tasks_department_status_due_idx
  on public.government_tasks (responsible_department, status, due_at);
create index if not exists government_tasks_creator_created_idx
  on public.government_tasks (created_by, created_at desc);
create index if not exists government_tasks_source_document_idx
  on public.government_tasks (source_document_id) where source_document_id is not null;
create index if not exists government_tasks_source_parliament_idx
  on public.government_tasks (source_parliament_item_id) where source_parliament_item_id is not null;

alter table public.government_tasks enable row level security;
revoke all on public.government_tasks from anon, authenticated;
grant select, insert, update on public.government_tasks to authenticated;

drop policy if exists government_tasks_read_related on public.government_tasks;
create policy government_tasks_read_related on public.government_tasks
for select to authenticated
using (
  (select private.is_superadmin())
  or (select private.can_manage('tasks','read'))
  or created_by = (select auth.uid())
  or exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.active = true
      and p.role = 'official'::public.account_role
      and p.department = government_tasks.responsible_department
  )
);

drop policy if exists government_tasks_create_authorized on public.government_tasks;
create policy government_tasks_create_authorized on public.government_tasks
for insert to authenticated
with check (
  created_by = (select auth.uid())
  and ((select private.is_superadmin()) or (select private.can_manage('tasks','create')))
);

drop policy if exists government_tasks_update_authorized on public.government_tasks;
create policy government_tasks_update_authorized on public.government_tasks
for update to authenticated
using (
  (select private.is_superadmin())
  or (select private.can_manage('tasks','update'))
  or exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.active = true
      and p.role = 'official'::public.account_role
      and p.department = government_tasks.responsible_department
  )
)
with check (
  (select private.is_superadmin())
  or (select private.can_manage('tasks','update'))
  or exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.active = true
      and p.role = 'official'::public.account_role
      and p.department = government_tasks.responsible_department
  )
);

create or replace function private.enforce_government_task_workflow()
returns trigger
language plpgsql
set search_path = pg_catalog, public, private
as $function$
declare
  v_uid uuid := auth.uid();
  v_manager boolean;
  v_department_official boolean;
  v_transition boolean := false;
begin
  if v_uid is null then return new; end if;

  v_manager := private.is_superadmin()
    or private.can_manage('tasks','update')
    or (tg_op = 'INSERT' and private.can_manage('tasks','create'));

  if tg_op = 'INSERT' then
    if new.created_by is distinct from v_uid then
      raise exception 'Task creator must match the authenticated account';
    end if;
    if not (private.is_superadmin() or private.can_manage('tasks','create')) then
      raise exception 'Government task creation permission is required';
    end if;
    if new.status <> 'assigned' or new.progress <> 0 then
      raise exception 'A new government task must begin in assigned state with zero progress';
    end if;
    if not exists (
      select 1 from public.institutions i
      where i.name = new.responsible_department
        and i.category = 'department'
        and i.active = true
    ) then
      raise exception 'Responsible department must be an active department in the national institution directory';
    end if;
    if new.source_document_id is not null and not exists (
      select 1 from public.documents d
      where d.id = new.source_document_id
        and d.module = 'official_docs'
        and d.status = 'published'
    ) then
      raise exception 'A task may only cite a published national official document';
    end if;
    if new.source_parliament_item_id is not null and not exists (
      select 1 from public.parliament_items p
      where p.id = new.source_parliament_item_id
        and p.status = 'approved'
    ) then
      raise exception 'A task may only cite an approved parliamentary decision';
    end if;
    new.updated_by := v_uid;
    new.updated_at := now();
    insert into public.audit_logs(actor_id,action,module,record_id,detail)
    values(v_uid,'government_task.created','tasks',new.id::text,
      jsonb_build_object('title',new.title,'department',new.responsible_department,
        'source_document_id',new.source_document_id,'source_parliament_item_id',new.source_parliament_item_id));
    return new;
  end if;

  if new.id is distinct from old.id
     or new.created_by is distinct from old.created_by
     or new.created_at is distinct from old.created_at
     or new.source_document_id is distinct from old.source_document_id
     or new.source_parliament_item_id is distinct from old.source_parliament_item_id then
    raise exception 'Task identity, creator, and decision source are immutable';
  end if;

  select exists (
    select 1 from public.profiles p
    where p.id=v_uid and p.active=true
      and p.role='official'::public.account_role
      and p.department=old.responsible_department
  ) into v_department_official;

  if new.status is distinct from old.status then
    v_transition := true;
    if v_manager then
      if not (
        (old.status='assigned' and new.status='cancelled')
        or (old.status='submitted' and new.status in ('returned','completed'))
        or (old.status='returned' and new.status in ('assigned','cancelled'))
        or (old.status in ('accepted','in_progress') and new.status='cancelled')
      ) then
        raise exception 'Invalid manager task transition: % -> %',old.status,new.status;
      end if;
      if new.status='returned' and length(btrim(coalesce(new.return_note,''))) < 10 then
        raise exception 'Returning a task requires at least 10 characters of written feedback';
      end if;
      if new.status='completed' then
        if length(btrim(coalesce(new.completion_note,''))) < 10 then
          raise exception 'Task completion requires at least 10 characters of acceptance notes';
        end if;
        new.progress := 100;
        new.completed_at := now();
      end if;
      if new.status='returned' then
        new.returned_at := now();
      end if;
      if new.status='assigned' then
        new.progress := 0;
        new.return_note := '';
        new.returned_at := null;
        new.accepted_at := null;
        new.started_at := null;
        new.submitted_at := null;
      end if;
    elsif v_department_official then
      if not (
        (old.status='assigned' and new.status='accepted')
        or (old.status='accepted' and new.status='in_progress')
        or (old.status='in_progress' and new.status='submitted')
        or (old.status='returned' and new.status='in_progress')
      ) then
        raise exception 'Invalid department task transition: % -> %',old.status,new.status;
      end if;
      if new.title is distinct from old.title
        or new.description is distinct from old.description
        or new.responsible_department is distinct from old.responsible_department
        or new.due_at is distinct from old.due_at
        or new.priority is distinct from old.priority
        or new.progress_note is distinct from old.progress_note and length(btrim(new.progress_note)) < 3 then
        raise exception 'Department staff may only update progress and submit task reports';
      end if;
      if new.status='accepted' then new.accepted_at := now(); end if;
      if new.status='in_progress' then new.started_at := coalesce(old.started_at,now()); end if;
      if new.status='submitted' then
        if length(btrim(coalesce(new.progress_note,''))) < 10 then
          raise exception 'Submitting a task report requires at least 10 characters of progress notes';
        end if;
        new.progress := 100;
        new.submitted_at := now();
      end if;
    else
      raise exception 'Task workflow permission is required';
    end if;
  elsif not v_manager and v_department_official then
    if new.title is distinct from old.title
      or new.description is distinct from old.description
      or new.responsible_department is distinct from old.responsible_department
      or new.due_at is distinct from old.due_at
      or new.priority is distinct from old.priority
      or new.completion_note is distinct from old.completion_note
      or new.return_note is distinct from old.return_note
      or new.progress < old.progress
      or new.progress > 99 then
      raise exception 'Department staff may only update progress notes and percentage before submission';
    end if;
    if old.status not in ('accepted','in_progress','returned') then
      raise exception 'Task progress can only be updated while accepted, in progress, or returned';
    end if;
  elsif not v_manager then
    raise exception 'Task management permission is required';
  end if;

  if new.status not in ('completed','submitted') and new.progress=100 then
    raise exception 'Only submitted or accepted tasks may have 100 percent progress';
  end if;
  if new.status='assigned' and new.progress<>0 then
    raise exception 'Assigned tasks must have zero progress';
  end if;

  new.updated_by := v_uid;
  new.updated_at := now();

  if v_transition then
    insert into public.audit_logs(actor_id,action,module,record_id,detail)
    values(v_uid,'government_task.workflow.transition','tasks',new.id::text,
      jsonb_build_object('from',old.status,'to',new.status,'progress',new.progress,
        'department',new.responsible_department,'progress_note',case when new.status='submitted' then new.progress_note else null end,
        'return_note',case when new.status='returned' then new.return_note else null end,
        'completion_note',case when new.status='completed' then new.completion_note else null end));
  elsif v_manager and (
    new.title is distinct from old.title
    or new.description is distinct from old.description
    or new.responsible_department is distinct from old.responsible_department
    or new.due_at is distinct from old.due_at
    or new.priority is distinct from old.priority
  ) then
    insert into public.audit_logs(actor_id,action,module,record_id,detail)
    values(v_uid,'government_task.updated','tasks',new.id::text,
      jsonb_build_object('department',new.responsible_department,'due_at',new.due_at,'priority',new.priority));
  end if;
  return new;
end;
$function$;

drop trigger if exists government_tasks_workflow_guard on public.government_tasks;
create trigger government_tasks_workflow_guard
before insert or update on public.government_tasks
for each row execute function private.enforce_government_task_workflow();

revoke all on function private.enforce_government_task_workflow() from public, anon, authenticated;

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
  or (module='tasks' and (
    (select private.can_manage('tasks','read'))
    or exists(select 1 from public.government_tasks task where task.id::text=audit_logs.record_id
      and (task.created_by=(select auth.uid()) or exists(
        select 1 from public.profiles p where p.id=(select auth.uid()) and p.active=true
          and p.role='official'::public.account_role and p.department=task.responsible_department
      )))
  ))
);
