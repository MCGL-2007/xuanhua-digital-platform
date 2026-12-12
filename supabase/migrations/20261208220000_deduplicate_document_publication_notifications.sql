-- Keep the hardened publication notification trigger and remove the legacy duplicate.
-- The retained trigger is documents_notify_on_publish, backed by
-- private.notify_users_when_document_published().
drop trigger if exists trg_notify_published_document on public.documents;

-- The legacy trigger function has no remaining trigger dependency.
drop function if exists public.notify_published_document();
