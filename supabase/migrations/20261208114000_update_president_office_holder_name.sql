-- Update the president's displayed office-holder name to the current
-- user-approved form without changing the institution hierarchy.
update public.institutions
set name = '联邦总统 明城-孤狼',
    updated_at = now()
where id = '60fece2b-692c-48eb-827c-62efb3e6e628'
  and name = '联邦总统 明狼';
