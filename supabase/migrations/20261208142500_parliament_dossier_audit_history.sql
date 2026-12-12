drop policy if exists "parliament participants read related audit events" on public.audit_logs;

create policy "parliament participants read related audit events"
on public.audit_logs
for select
to authenticated
using (
  module = 'parliament'
  and (
    (select private.can_manage('parliament', 'read'))
    or exists (
      select 1
      from public.parliament_items item
      where item.id::text = audit_logs.record_id
        and item.submitted_by = (select auth.uid())
    )
  )
);
