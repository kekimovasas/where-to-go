# Production schema audit

Source: owner-provided read-only PostgreSQL catalog export. Production is main on Vercel, Supabase project dzksqpmvqaauplwczijg. The migration ledger is absent; pgcrypto 1.3 exists. This records current definitions, not proof of what ran in the past.

| Legacy file | Observed state |
| --- | --- |
| schema.sql | RLS is enabled on all five listed existing tables. Categories have no sort_order, type check or (type, name) unique constraint; name and is_active are nullable. Place and collection titles are nullable. Collections.is_published is nullable with no default, and its public read policy is not restricted to published rows. Events.place_id defaults to auth.uid() and has neither the proposed FK nor index. Collection items have nullable references with auth.uid() defaults, no proposed FK, check or secondary index, and nullable smallint sort_order with no default. Favorites and the debug table are absent. |
| admin_events_policies.sql | Four named event admin policies exist with auth.role() checks rather than literal true. Named category and place admin policies are absent. Public read policies on those tables are not equivalent to CRUD access. |
| admin_events_rls_fix.sql | The authenticated event CRUD grants and role checks are present. Separate permissive event INSERT, UPDATE and DELETE policies target PUBLIC, so the named admin policies do not enforce an admin boundary. |
| users_debug_logs.sql | Neither the table nor its identity sequence is present. The associated index, policy and grants are therefore absent. |

Do not replay these files or register them as applied migrations. Keep them outside supabase/migrations. Add only reviewed incremental changes with new timestamped filenames; test changes against a schema-only staging copy, not merely the disposable PostgreSQL smoke test. Review event write access separately before changing policies so legitimate admin access is not lost.

The smoke workflow has no production secrets. Production deployment remains disabled in this PR: first configure a production-only GitHub Environment, verify no second migration runner is enabled, and make migration success precede production publication. Do not initialize the production ledger or change Vercel production settings as part of this audit.
