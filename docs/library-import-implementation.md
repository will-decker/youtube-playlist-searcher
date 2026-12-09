**Connected library — implementation and setup**

The selected approach is staged modernization: Next.js 16, TypeScript for new application/server code, and PostgreSQL. Existing Pages Router screens remain available; `/library` uses the App Router. React and CSS tooling were upgraded while preserving the existing visual style. Better Auth handles Google OAuth, sessions, state/PKCE, and provider token refresh. OAuth tokens are encrypted at rest and browser token endpoints are blocked.

The alternatives considered were a clean Next.js rebuild and a React Router/Vite rebuild. Both are viable, but neither addresses import reliability by itself. The current app is small and its styles, parsing helpers, and transcript viewer remain reusable. Staging the migration avoids replacing unrelated screens before the connected-library workflow is proven. Next.js supports Pages and App Router routes in the same application. [Migration documentation](https://nextjs.org/docs/app/guides/migrating/app-router-migration).

**Implemented behavior**

- Connect Google with `youtube.readonly` plus the identity scopes required for sign-in.
- List owned playlists, including private playlists permitted by the selected account. More than 50 playlists can be discovered through the next-page control.
- Import every playlist membership in batches of 50 and enrich video metadata in batches. Duplicate video IDs remain separate memberships.
- Save checkpoints transactionally; recover expired worker leases and resume paused jobs.
- Verify membership IDs, positions, and etags in a second traversal before publishing the snapshot. The previous verified snapshot remains visible during refresh and after failures. YouTube does not offer an atomic read snapshot; changes after final verification remain possible.
- Search the complete saved snapshot by title, description, or actual uploader. Render 50 rows at a time with playlist/snapshot-bound requests.
- Distinguish publication dates from playlist-added dates. Missing metadata remains unknown and visible.
- Cancel jobs, reconnect after authorization errors, and disconnect/delete app data without changing YouTube playlists.
- Enforce per-user/project read budgets and remove stale API data after 30 days through the worker.

**Storage and runtime**

Application and authentication tables live in the private `playlist_app` schema, accessed only by the Node server. There is no browser database SDK or exposed database key. Every library query is scoped to the authenticated user. Use a dedicated database and role. On Supabase, keep this schema out of the Data API's exposed schemas. Use a direct connection or session pooler because connections set a schema search path; transaction pooling needs a separate connection strategy.

`server/imports.ts` owns the job state machine. A lease prevents concurrent workers from committing the same page. A second state check inside the transaction makes cancellation effective even when a fetch was in flight. Changed counts, repeated tokens, duplicate memberships across pages, or changed verification evidence pause the job with a restart instruction.

The browser can advance an import while the library is open. Run `npm run worker` as a supervised Node process to continue imports after the browser closes and perform hourly retention cleanup. A hosted pilot needs both the app and a long-running worker. A serverless Next.js deployment alone is insufficient for unattended jobs and cleanup. A managed queue can replace this worker later without changing the persisted import model.

Transient failures pause rather than retry indefinitely. Token renewal failures require reconnection. App budgets use UTC days, separately from YouTube's actual quota/reset schedule; upstream quota errors are handled independently.

**Live setup**

The local pilot is configured with dedicated Supabase PostgreSQL and a Google Web OAuth client. Credentials are stored only in the ignored `.env.local` with owner-only file permissions. New checkouts and hosted deployments still need their own secret configuration.

| Setting | Local pilot |
| --- | --- |
| Supabase organization | will-decker's Org |
| Supabase project | [Playlist Searcher](https://supabase.com/dashboard/project/zrdicztmbyvnjtzucdwg), `zrdicztmbyvnjtzucdwg`, US East (North Virginia), Free plan |
| PostgreSQL connection | Session pooler `aws-0-us-east-1.pooler.supabase.com:5432`; dedicated `playlist_app` role and schema |
| Google Cloud project | [Playlist Searcher](https://console.cloud.google.com/auth/clients?project=playlist-searcher-387005), `playlist-searcher-387005`; YouTube Data API v3 enabled |
| OAuth application/client | VidList Pro / VidList Pro local pilot; External, Testing; one approved pilot test user |
| Callback | `http://localhost:3000/api/auth/callback/google` |
| Declared permissions | `openid`, identity email/profile, `youtube.readonly` |

All nine authentication/library tables are owned by the dedicated server role. It has no superuser, database-creation, role-creation, or RLS-bypass privilege. Supabase `anon`, `authenticated`, and `service_role` cannot use the private schema. RLS is enabled without browser policies; the table-owning Node server intentionally bypasses RLS and enforces user isolation in its queries. This is Better Auth, not Supabase Auth: do not add `auth.uid()` policies to these tables.

The session pooler connection was verified with TLS 1.3 and certificate authorization. The local URL uses `sslmode=verify-full` and `sslrootcert` pointing to `.local/supabase-ca.crt`, downloaded from the certificate link in the Supabase database settings. Provision that CA file at the correct absolute path when moving environments; do not disable certificate validation. `pg_stat_ssl` describes the pooler-to-database connection and does not verify the client's TLS socket.

Migrations were applied twice successfully, including against the restricted role. An existing pre-provisioned schema no longer requires database-wide `CREATE`. The live advisor's unindexed account foreign key was fixed. Remaining advisories are informational: [RLS enabled without policies](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy), intentional for these server-only tables, and [unused indexes](https://supabase.com/docs/guides/database/database-linter?lint=0005_unused_index) on the new database.

1. Use Node 24 LTS (`.nvmrc`), run `npm ci`, and add the server variables from `.env.example` to `.env.local` or a deployment secret store. Preserve unrelated existing values. Generate a high-entropy `BETTER_AUTH_SECRET`; do not commit it or paste it into chat.
2. Connect a dedicated PostgreSQL database. A managed service such as Supabase is suitable. For the local alternative, set a unique `POSTGRES_PASSWORD`, start Docker, and run `docker compose --env-file .env.local up -d database`. Set `DATABASE_URL` to the matching PostgreSQL URL on `127.0.0.1:54321`, database/user `vidlist`.
3. Enable YouTube Data API v3 in the selected Google Cloud project. Configure an OAuth consent screen and a Web application OAuth client. Add the pilot account as a test user when in testing mode. Reuse the API-key project if it is the intended project for this product.
4. Register `http://localhost:3000/api/auth/callback/google` and use the matching `BETTER_AUTH_URL=http://localhost:3000`. Production requires its own exact HTTPS URI/origin. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` securely. Google testing-mode refresh tokens may expire; the reconnect flow is required. [Google web-server OAuth](https://developers.google.com/identity/protocols/oauth2/web-server), [Better Auth Google setup](https://better-auth.com/docs/authentication/google).
5. Run `npm run db:migrate` to create the private schema, apply the installed Better Auth schema, and create the library tables/indexes. Migrations do not run during page requests.
6. Run `npm run dev`, open `/library`, connect Google, select the intended account/channel, and choose **Find my playlists**. Import an owned playlist, wait for verification, and reload to confirm persistence.
7. Run `npm run worker` separately. Verify a browser-closed import, expiry/reconnection, cancellation, and disconnect/deletion before completing pilot acceptance.

The pilot completed real Google consent and selected the `dubtek` YouTube brand account. Playlist discovery returned 80 owned playlists over two pages, including private playlists. Two private playlists completed import and a second verification traversal: Creative coding + generative art (64/64) and Framer (642/642). The Framer job was observed running before the library tab closed and completed through the separate worker. SQL confirmed the stored counts, unique membership IDs, positions 0–63 and 0–641, and complete jobs. Framer retained 13 entries with unavailable metadata. Both snapshots remained available after reopening the app; Framer displayed 642 results across 13 pages. The 64-entry snapshot showed entries 51–64 on page two; searching for the title at display position 63 returned it on search page one, proving search covers the stored snapshot. The final live library page reported no browser warning/error logs.

Access-token renewal was tested by expiring the pilot account's cached expiry timestamp, renewing through the actual Better Auth server API, and checking the resulting future expiry, retained refresh token, and ciphertext storage without printing token values. Renewal passed. This does not simulate a revoked grant or Google's testing-mode refresh-token expiry. Those reconnect cases and disconnect/deletion still require separate live acceptance. No playlist write scopes or mutation methods are implemented in this slice.

**Verification**

November 1 AI review update: `db/003-ai-review.sql` adds durable runs and membership-specific suggestions in the same private server schema. It was applied to the live Supabase pilot. AI suggestions never change manual decisions until approved, and cannot overwrite protection or intervening edits. The expanded suite passes 72 tests. The first Framer run safely skipped all 642 protected entries with zero provider calls; Will then explicitly authorized clearing all protection for AI review. The full review completed with 542 Keep, 94 Later, and 6 Removal-candidate proposals, all awaiting approval. Synthetic API and browser checks cover approval, dismissal, and unprotecting without approving real suggestions. See [AI review setup and evidence](ai-review-implementation.md) for the live run, limits, and remaining quality evaluation.

October 31 review workspace update: `/library` now supports full-snapshot sorting by original position, title, creator, publication date, added date, and numeric duration. Filters combine search, creator, availability, review decision, repeated video IDs within the playlist, duration ranges, and an inclusive UTC date range for publication or added dates. Unknown metadata is preserved and sorts last. Duplicate detection runs before filtering/pagination.

Bulk selection supports individual memberships, the visible page, and all matching memberships across pages (up to 10,000). Selection survives paging and sorting; search/filter changes, switching playlists, reloading, and publishing a new snapshot clear it. Only review decisions are durable. The selected playlist is retained in the URL.

`db/002-review.sql` stores Keep / protect, Review later, and Removal candidate in `playlist_decision`, keyed by user, playlist, and playlist-item ID, independently of import jobs. Reimports preserve decisions for the same membership; another occurrence of the same video starts separately. Protected entries are skipped by bulk Later/Removal actions. Clearing protection requires an explicit Clear decision / unprotect confirmation. These decisions never call a YouTube write API. Decisions follow the existing playlist/account deletion and retention lifecycle; they are not an indefinite archive after the underlying library is deleted.

Review writes require the app origin, an authenticated user, an owned playlist, a matching snapshot and review revision, and valid membership IDs. Playlist-row locking and revision checks reject conflicting saves or stale selections. `002-review.sql` also backfills numeric durations through a generated column. The added table remains in the private server schema with RLS enabled and no browser-role access; the existing informational [RLS-without-policies advisory](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy) is intentional for this architecture.

The expanded suite passes 55 tests, including numeric/unknown duration sorting, combined filters, selection across pages, duplicate membership independence, protected-item handling, account isolation, simultaneous saves, snapshot replacement, deletion cascades, and API origin/session enforcement. TypeScript and production build pass. Live Framer checks verified 642 entries, 629 known durations, 13 unavailable entries, a 78-entry combined creator/duration/date filter, all-match selection, 100 entries selected across two pages, decision persistence after reload, and protected entries surviving a bulk removal-candidate action. Temporary test decisions were restored to Unreviewed. The in-app browser checks covered desktop 1280×720 and mobile 390×844, with no horizontal overflow or console warnings/errors; mobile filtering and page selection worked. The existing Playwright fixtures were updated for the review response format but the Playwright suite was not rerun for this change.

The October 30 implementation passed 46 automated tests, six Chrome browser checks (desktop 1440×1000 and mobile 390×844), the production build, TypeScript checking, and a dependency audit with zero reported vulnerabilities. The 46 tests and typecheck passed again after hosted schema hardening. Connected-library browser checks reported no JavaScript exceptions or console errors. Automated browser screenshots use fixtures; the later in-app-browser checks described above use the real pilot account.

The final October 31 production rebuild used `npm run build -- --webpack` successfully. The sandbox blocked Turbopack's local CSS-worker port binding; the supported Webpack build avoided that environment restriction without changing the application build script.

`npm test` exercises the repository with an embedded PostgreSQL engine (PGlite), including persistence across close/reopen. OAuth tests use the production Better Auth adapter and migration through a PostgreSQL-compatible pool; they check state/PKCE, authorization scopes, and invalid callbacks without contacting Google. They do not establish successful live consent or renewal.

`npm run typecheck` and `npm run build` validate the mixed router application. `npm audit` was clean after compatible CSS tooling updates.

With a server at `http://localhost:3000`, run `npm run test:e2e`. Override `PLAYWRIGHT_BASE_URL` for another local origin. Connected-library screens use explicitly mocked browser responses. Screenshots/results are written under `/tmp`. Tests use installed Chrome; adjust the Playwright channel for another environment.

The preexisting Button edit and project documents were preserved. The transcript timing defect, playlist writes, production waitlist storage, and a complete landing-page modernization remain separate work. Metadata-based AI review is now implemented as the local pilot described above.
