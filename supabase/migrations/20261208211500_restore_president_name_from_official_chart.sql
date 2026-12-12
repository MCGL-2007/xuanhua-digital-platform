-- Restore the president title exactly as shown in the user's current official
-- central-government organization chart. The chart labels the office holder 明狼.
update public.institutions
set name = '联邦总统 明狼',
    updated_at = now()
where id = '60fece2b-692c-48eb-827c-62efb3e6e628'
  and name = '联邦总统 明城-孤狼';
