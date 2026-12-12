-- Cover foreign-key lookups identified by the Supabase database linter.
create index if not exists national_symbol_revisions_changed_by_idx
  on public.national_symbol_revisions (changed_by);
create index if not exists national_symbol_versions_changed_by_idx
  on public.national_symbol_versions (changed_by);
create index if not exists xh_election_ballots_voter_id_idx
  on public.xh_election_ballots (voter_id);
create index if not exists xh_election_candidates_created_by_idx
  on public.xh_election_candidates (created_by);
create index if not exists xh_poll_topics_created_by_idx
  on public.xh_poll_topics (created_by);
