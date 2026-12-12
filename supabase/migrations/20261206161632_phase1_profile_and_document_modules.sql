alter table public.profiles add column if not exists area text, add column if not exists bio text not null default '';
alter table public.documents drop constraint if exists documents_module_check;
alter table public.documents add constraint documents_module_check check (module = any (array['notices'::text,'laws'::text,'election'::text,'official_docs'::text]));
