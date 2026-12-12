drop policy if exists governance_tasks_read_scoped on public.governance_tasks;
create policy governance_tasks_read_scoped on public.governance_tasks
for select to authenticated
using (
  (select private.is_superadmin())
  or (select private.can_manage('governance_tasks','read'))
  or (select private.can_manage('governance_tasks','create'))
  or (select private.can_manage('governance_tasks','update'))
  or created_by = (select auth.uid())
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