-- Correctly validate option_N against the JSON array length, rather than matching option_N as an option label.
drop policy if exists xh_poll_ballots_own_insert_open_topic on public.xh_poll_ballots;
create policy xh_poll_ballots_own_insert_open_topic on public.xh_poll_ballots
for insert to authenticated
with check (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.xh_poll_topics p
    where p.id = poll_id
      and p.status = 'open'
      and substring(choice_key from '^option_([0-5])$')::integer < jsonb_array_length(p.options)
  )
);
