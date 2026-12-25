create index if not exists representative_applications_reviewed_by_idx
 on public.representative_applications(reviewed_by);
create index if not exists representative_registry_issued_by_idx
 on public.representative_registry(issued_by);
create index if not exists representative_registry_ended_by_idx
 on public.representative_registry(ended_by);
create index if not exists representative_events_actor_idx
 on public.representative_credential_events(actor_id);
create index if not exists representative_events_rep_idx
 on public.representative_credential_events(representative_id);