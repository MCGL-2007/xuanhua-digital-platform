-- Prevent former, suspended, or downgraded assignees from retaining access
-- to departmental task records and their audit history.
drop policy if exists governance_tasks_read_scoped on public.governance_tasks;
create policy governance_tasks_read_scoped on public.governance_tasks
for select to authenticated
using (
  (select private.is_superadmin())
  or (select private.can_manage('governance_tasks','read'))
  or (select private.can_manage('governance_tasks','create'))
  or (select private.can_manage('governance_tasks','update'))
  or created_by = (select auth.uid())
  or (
    assigned_to = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.active = true
        and p.role = 'official'::public.account_role
    )
  )
  or exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.active = true
      and p.role = 'official'::public.account_role
      and p.department = governance_tasks.assigned_department
      and governance_tasks.assigned_to is null
  )
);

drop policy if exists governance_tasks_update_scoped on public.governance_tasks;
create policy governance_tasks_update_scoped on public.governance_tasks
for update to authenticated
using (
  (select private.is_superadmin())
  or (select private.can_manage('governance_tasks','update'))
  or (
    assigned_to = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.active = true
        and p.role = 'official'::public.account_role
    )
  )
  or exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.active = true
      and p.role = 'official'::public.account_role
      and p.department = governance_tasks.assigned_department
      and governance_tasks.assigned_to is null
  )
)
with check (
  (select private.is_superadmin())
  or (select private.can_manage('governance_tasks','update'))
  or (
    assigned_to = (select auth.uid())
    and exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid())
        and p.active = true
        and p.role = 'official'::public.account_role
    )
  )
  or exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid())
      and p.active = true
      and p.role = 'official'::public.account_role
      and p.department = governance_tasks.assigned_department
      and governance_tasks.assigned_to is null
  )
);

drop policy if exists "audit logs scoped read" on public.audit_logs;
create policy "audit logs scoped read" on public.audit_logs
for select to authenticated
using (
  (select private.is_superadmin())
  or (module='parliament' and (
    (select private.can_manage('parliament','read'))
    or exists (
      select 1 from public.parliament_items item
      where item.id::text = audit_logs.record_id
        and item.submitted_by = (select auth.uid())
    )
  ))
  or (module='meetings' and (
    (select private.can_manage('meetings','read'))
    or exists (
      select 1 from public.xh_meetings meeting
      where meeting.id::text = audit_logs.record_id
        and meeting.created_by = (select auth.uid())
    )
  ))
  or (module='governance_tasks' and (
    (select private.can_manage('governance_tasks','read'))
    or (select private.can_manage('governance_tasks','update'))
    or exists (
      select 1 from public.governance_tasks task
      where task.id::text = audit_logs.record_id
        and (
          task.created_by = (select auth.uid())
          or (
            task.assigned_to = (select auth.uid())
            and exists (
              select 1 from public.profiles p
              where p.id = (select auth.uid())
                and p.active = true
                and p.role = 'official'::public.account_role
            )
          )
          or exists (
            select 1 from public.profiles p
            where p.id = (select auth.uid())
              and p.active = true
              and p.role = 'official'::public.account_role
              and p.department = task.assigned_department
              and task.assigned_to is null
          )
        )
    )
  ))
);
