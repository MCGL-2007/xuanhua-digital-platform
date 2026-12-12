create or replace function private.enforce_parliament_item_workflow()
returns trigger
language plpgsql
set search_path = pg_catalog, public, private
as $$
declare
  actor uuid := auth.uid();
  manager boolean := coalesce(private.is_superadmin(), false)
    or coalesce(private.can_manage('parliament', 'update'), false);
begin
  -- Trusted backend/service operations have no end-user JWT and remain available.
  if actor is null then
    if tg_op = 'UPDATE' then
      new.updated_at := now();
    end if;
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.submitted_by is distinct from actor then
      raise exception 'A parliamentary item must be registered by its authenticated submitter'
        using errcode = '42501';
    end if;
    if new.status not in ('draft', 'submitted') then
      raise exception 'A parliamentary item can only be registered as draft or submitted'
        using errcode = '23514';
    end if;
    return new;
  end if;

  if new.id is distinct from old.id
     or new.submitted_by is distinct from old.submitted_by
     or new.created_at is distinct from old.created_at then
    raise exception 'The parliamentary record identity and submitter are immutable'
      using errcode = '23514';
  end if;

  if old.status = 'archived' then
    if new is distinct from old then
      raise exception 'Archived parliamentary records are read-only'
        using errcode = '55000';
    end if;
    return new;
  end if;

  if new.status is distinct from old.status then
    if manager then
      if not (
        (old.status = 'submitted' and new.status = 'under_review')
        or (old.status = 'under_review' and new.status in ('approved', 'rejected'))
        or (old.status in ('approved', 'rejected') and new.status = 'archived')
      ) then
        raise exception 'Invalid parliamentary workflow transition: % -> %', old.status, new.status
          using errcode = '23514';
      end if;
    else
      if old.submitted_by is distinct from actor
         or not (
           (old.status = 'draft' and new.status in ('draft', 'submitted'))
           or (old.status = 'submitted' and new.status = 'submitted')
         ) then
        raise exception 'Submitters may only edit their own draft or pending-submission record'
          using errcode = '42501';
      end if;
    end if;
  elsif not manager and old.submitted_by is distinct from actor then
    raise exception 'Only the submitter or an authorized parliamentary officer may edit this record'
      using errcode = '42501';
  end if;

  if new.status in ('approved', 'rejected', 'archived')
     and length(btrim(coalesce(new.decision_text, ''))) < 10 then
    raise exception 'A formal parliamentary decision requires at least 10 characters of written reasons'
      using errcode = '23514';
  end if;

  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists parliament_items_workflow_guard on public.parliament_items;
create trigger parliament_items_workflow_guard
before insert or update on public.parliament_items
for each row execute function private.enforce_parliament_item_workflow();

revoke all on function private.enforce_parliament_item_workflow() from public, anon, authenticated;
