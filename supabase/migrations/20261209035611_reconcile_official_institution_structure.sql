-- Reconcile the live institution and meeting catalogs with the current approved structure.
-- The abolished institution is deactivated rather than hard-deleted so historical references remain intact.
begin;

with abolished as (
  select id, parent_id
  from public.institutions
  where name = '全国最高委员会' and active = true
)
update public.institutions child
set parent_id = abolished.parent_id,
    updated_at = now()
from abolished
where child.parent_id = abolished.id;

update public.institutions
set active = false,
    updated_at = now()
where name = '全国最高委员会'
  and active = true;

do $$
begin
  if exists (
    select 1 from public.institutions
    where name = '全国行政委员会' and active = true
  ) then
    update public.institutions
    set active = false, updated_at = now()
    where name = '中央行政委员会' and active = true;
  else
    update public.institutions
    set name = '全国行政委员会',
        nature = coalesce(nullif(nature, ''), '联邦总统兼任主席的中央行政统筹机构'),
        updated_at = now()
    where name = '中央行政委员会' and active = true;
  end if;
end;
$$;

-- Archive only records explicitly tied to the abolished council election.
-- Presidential and current National Soviet elections remain untouched.
update public.documents
set status = 'archived',
    updated_at = now()
where module = 'election'
  and status <> 'archived'
  and (
    title ilike '%全国最高委员会%'
    or body ilike '%全国最高委员会%'
  );

-- Existing meeting records retain their history; only the outdated meeting-type label is normalized.
update public.xh_meetings
set meeting_type = '全国行政委员会会议',
    updated_at = now()
where meeting_type in ('全国最高委员会会议', '中央行政委员会会议');

commit;
