# Supabase migration history reconciliation

Last checked: 2026-12-10  
Project: production Supabase project used by the Xuanhua Android app.

## Current finding

The live database reports **57 applied migration records**. The repository contains **35 SQL migration files** on the main branch at the time of inspection (before this reconciliation PR adds the already-applied RPC documentation migration).

The comparison is not a simple count mismatch:

- 21 repository files have an exact version match in the live migration history.
- 13 migration names exist in both places, but their timestamps differ. These must be treated as historical renumbering until the original SQL and deployment history are recovered.
- 22 live migration records have no same-named SQL file in the repository.
- 2 repository files have no same-named live migration record: `initial_schema` and `role_scope_self_read`.

## Live migration records without same-named repository files

| Version | Name |
|---|---|
| 20261206151023 | xuanhua_platform_core |
| 20261206151300 | harden_admin_and_rls |
| 20261206152406 | allow_users_to_read_own_role_scopes |
| 20261206152754 | optimize_role_scope_rls_policies |
| 20261206234827 | optimize_profile_update_policy_and_parliament_fk_index |
| 20261207044023 | add_private_planner_tasks |
| 20261207044834 | civic_square_and_notifications |
| 20261207044903 | civic_post_author_display_name |
| 20261207045020 | secure_file_records_and_civic_comment_alerts |
| 20261207045123 | grant_cloud_file_record_access |
| 20261207045145 | file_categories_and_verified_civic_authors |
| 20261207133915 | expand_file_archive_metadata |
| 20261207134724 | editable_national_symbols_and_archive_categories |
| 20261207135206 | seed_xuanhua_institution_hierarchy |
| 20261207140237 | add_editable_institution_chart_asset |
| 20261207160325 | national_symbol_revision_history |
| 20261207160530 | national_symbol_version_history |
| 20261207161039 | allow_users_to_write_own_audit_events |
| 20261207161351 | restrict_symbol_revision_trigger_execute |
| 20261207161537 | file_record_metadata_revision_history |
| 20261207161815 | track_cloud_file_content_versions |
| 20261208085155 | guard_vote_aggregate_fields |

## Same migration name, different version

| Live version | Repository version | Name |
|---|---|---|
| 20261208082820 | 20261208090000 | cloud_deliberation_voting |
| 20261208082947 | 20261208093000 | fix_poll_ballot_option_validation |
| 20261208084643 | 20261208100000 | cloud_election_rehearsal |
| 20261208092244 | 20261208103000 | guard_profile_privilege_fields |
| 20261208092536 | 20261208110000 | allow_service_role_profile_admin |
| 20261208093023 | 20261208113000 | index_fk_columns_for_cloud_workflows |
| 20261208093107 | 20261208114000 | update_president_office_holder_name |
| 20261208130420 | 20261208211500 | restore_president_name_from_official_chart |
| 20261208135416 | 20261208220000 | deduplicate_document_publication_notifications |
| 20261208142458 | 20261208142500 | parliament_dossier_audit_history |
| 20261208151434 | 20261208151235 | governance_task_audit_update_scope |
| 20261209235323 | 20261210090000 | citizen_registry_wallet_ledger |
| 20261209235927 | 20261210103000 | tighten_citizen_privacy_and_duplicate_guard |

## Repository files absent from the live version/name list

- `202612060001_initial_schema.sql`
- `202612060002_role_scope_self_read.sql`

These may be local bootstrap artifacts or superseded migration files. Do not apply them to production merely to make the version list match.

## Safe operating rules

1. Do not delete, rewrite, or re-version already-applied migration records to force a match.
2. Do not replay a repository migration just because its timestamp differs from the live timestamp.
3. Recover missing historical SQL from Git history, backups, or a schema snapshot before attempting a clean-room rebuild.
4. Keep all new migrations append-only, uniquely timestamped, and apply them to the database before or as part of the same reviewed deployment.
5. Before provisioning a new environment, create and test a verified baseline schema from the live database, then replay only migrations proven to be subsequent to that baseline.
6. Re-run the version/name comparison after every migration PR.

## Privileged citizen and wallet RPC note

The functions `public.xh_review_citizen_application` and `public.xh_wallet_adjust` intentionally remain `SECURITY DEFINER`: clients have no direct write permission to the underlying sensitive tables. Both functions use an empty `search_path`, schema-qualified objects, and require the caller to be an active `superadmin`. Their EXECUTE permission is explicitly limited to `authenticated`; anonymous and PUBLIC execution is revoked.

The Supabase linter warning for authenticated execution is therefore an intentional privileged-RPC pattern, not proof that all signed-in users can successfully perform the operation. Authorization must continue to be tested at the function boundary.

## Remaining dashboard-only setting

Leaked-password protection is an Auth dashboard setting and is not changed by SQL migrations. It still needs to be enabled in Supabase Dashboard under Authentication / Password Security, then verified with the project security checks.

## Post-reconciliation repository state

After the RPC documentation migration was synchronized to its actual production version (`20261210041100`), the current comparison is:

- 57 applied database migrations.
- 36 SQL migration files in the repository.
- 22 exact version matches.
- 13 same-name migrations whose repository timestamp differs from the production record.
- 22 applied database migrations whose SQL file is still absent from the repository.
- 2 repository bootstrap files without same-name applied migration records.

The 13 timestamp mismatches and 22 absent historical SQL files remain unresolved source-history drift. This document records the drift; it does not claim that a clean-room migration replay is ready. A verified schema baseline and recovered historical SQL are still required before new-environment provisioning can be certified.
