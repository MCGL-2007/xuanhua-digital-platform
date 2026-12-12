create or replace function private.notify_users_when_document_published()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'published'
     and (tg_op = 'INSERT' or old.status is distinct from new.status) then
    insert into public.user_notifications (user_id, title, body, category, source_id)
    select
      p.id,
      case new.module
        when 'notices' then '玄华政务公告已发布'
        when 'laws' then '玄华法律文件已发布'
        when 'election' then '玄华选举文件已发布'
        when 'official_docs' then '玄华国家公文已签发'
        else '玄华政务文件已发布'
      end,
      '《' || new.title || '》已正式发布，请前往相关栏目查阅。',
      new.module,
      new.id
    from public.profiles as p
    where p.active = true;
  end if;
  return new;
end;
$$;

revoke all on function private.notify_users_when_document_published() from public, anon, authenticated;

drop trigger if exists documents_notify_on_publish on public.documents;
create trigger documents_notify_on_publish
after insert or update of status on public.documents
for each row
execute function private.notify_users_when_document_published();
