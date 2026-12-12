create or replace function private.capture_audit_log()
returns trigger language plpgsql security definer
set search_path = pg_catalog, public, private
as $$
declare actor uuid; row_data jsonb; row_id text; action_name text;
begin
  actor := auth.uid();
  if actor is null then
    if tg_op = 'DELETE' then return old; else return new; end if;
  end if;
  if tg_op = 'DELETE' then row_data := to_jsonb(old); else row_data := to_jsonb(new); end if;
  row_id := coalesce(row_data ->> 'id', row_data ->> 'user_id', row_data ->> 'record_id');
  action_name := lower(tg_table_name) || '.' || lower(tg_op);
  insert into public.audit_logs(actor_id, action, module, record_id, detail)
  values (actor, action_name,
    case tg_table_name when 'documents' then 'documents' when 'institutions' then 'institutions'
      when 'feedback' then 'feedback' when 'parliament_items' then 'parliament'
      when 'profiles' then 'accounts' when 'role_scopes' then 'accounts' else tg_table_name end,
    row_id, jsonb_build_object('operation', tg_op, 'table', tg_table_name));
  if tg_op = 'DELETE' then return old; else return new; end if;
end;
$$;
revoke all on function private.capture_audit_log() from public, anon, authenticated;
drop policy if exists "audit authenticated insert" on public.audit_logs;
revoke insert, update, delete on public.audit_logs from anon, authenticated;
grant select on public.audit_logs to authenticated;
drop trigger if exists audit_documents_changes on public.documents;
create trigger audit_documents_changes after insert or update or delete on public.documents for each row execute function private.capture_audit_log();
drop trigger if exists audit_institutions_changes on public.institutions;
create trigger audit_institutions_changes after insert or update or delete on public.institutions for each row execute function private.capture_audit_log();
drop trigger if exists audit_feedback_changes on public.feedback;
create trigger audit_feedback_changes after insert or update or delete on public.feedback for each row execute function private.capture_audit_log();
drop trigger if exists audit_parliament_changes on public.parliament_items;
create trigger audit_parliament_changes after insert or update or delete on public.parliament_items for each row execute function private.capture_audit_log();
drop trigger if exists audit_profiles_changes on public.profiles;
create trigger audit_profiles_changes after update on public.profiles for each row execute function private.capture_audit_log();
drop trigger if exists audit_role_scopes_changes on public.role_scopes;
create trigger audit_role_scopes_changes after insert or update or delete on public.role_scopes for each row execute function private.capture_audit_log();
