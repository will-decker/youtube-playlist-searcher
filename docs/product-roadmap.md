# Product roadmap and delivery backlog

October 2, 2026. Proposed delivery sequence, not a dated commitment. Confirmed user priority: clean up and organize regular playlists they created.

November 1 status: the local pilot now includes AI-assisted relevance and possible-obsolescence review, with saved explanations/evidence, explicit approvals/dismissals, protection checks, resumable batches, and request budgets. This brings a bounded part of milestone 4 forward at Will's request. The initial run skipped all 642 protected Framer entries without provider calls; Will then authorized unprotecting them for a full review. Suggestions require his approval, and measured accuracy remains unevaluated. Topic grouping, YouTube writes, Chrome integration, production eligibility, and commercial validation remain outstanding. See [implementation and verification](ai-review-implementation.md). Earlier status paragraphs below are historical checkpoints.

October 31 status: dedicated Supabase storage and live Google OAuth are configured. Real 64- and 642-entry imports, discovery pagination, background completion, and token renewal passed. The manual review workspace now adds sorting, combined filters, cross-page/all-match selection, and saved protected/later/removal-candidate decisions. Remaining write operations, Chrome companion, AI assessments, and commercial release work remain future milestones. The October 30 status below is retained as a dated planning checkpoint.

October 30 update: staged modernization and the read-only library implementation are in place; live database/OAuth/import acceptance remains pending. Will requested Chrome-extension consideration and a monetization objective for future decisions. The extension is now a near-term experiment rather than a deferred backlog item. The [extension and monetization strategy](extension-and-monetization-strategy-2026-10-30.md) records architecture, platform constraints, competition, pricing hypotheses, and validation. Earlier Linear assessments below remain dated historical snapshots.

## Milestones and exit criteria

| Order | Outcome | Acceptance evidence |
| --- | --- | --- |
| 0 — Foundation | A truthful, maintainable pilot baseline | Supported framework/runtime; secrets remain server-side; bounded endpoint use; working tests/build; accurate landing claims; production waitlist replaced or disabled; privacy/data-flow decisions recorded |
| 1 — Owned library | See and search all entries in selected owned playlists | OAuth read access; account/channel identity visible; complete paginated import; progress and completeness; persisted state after reload; no mixing of playlist tokens/results; reconnect/revoke/delete flows; private playlist test |
| 1b — Chrome companion experiment | Use the library alongside YouTube with less context switching | User-opened side panel; meaningful search/import status within the panel; correct playlist/account identity; explicit extension authentication; shared server jobs; narrow permissions; web-only versus panel task comparison; no injected YouTube controls without required approval |
| 2 — Reviewed organization | Create a useful new playlist from selected videos | Bulk selection; exact proposed destination/privacy/items; explicit apply; bounded quota-aware job; per-item outcomes; verify destination membership; retry uncertain operations without accidental duplicates; source unchanged during copy |
| 3 — Cleanup | Remove or move selected memberships with confidence | Review exact source item IDs; protect/keep decisions persist; copy verified before source removal; changed-source revalidation; partial failures/recovery visible; best-effort restoration limits explained |
| 4 — AI assistance | Better grouping/relevance suggestions with evidence | Permitted input/provider flow documented; evaluation set; rationale and uncertainty; editable groups; rejected suggestions preserved; no writes directly from model output |
| 5 — External beta and paid validation | Other people return and pay for independently valuable organization workflows | Pilot reliability and quota capacity demonstrated; applicable OAuth verification; truthful marketing; durable storage; accessible critical flows; support/error monitoring; observed repeat usage, concrete paid-offer tests, and measured unit economics |

Milestones 0 and 1 can share a delivery cycle. AI feasibility can be researched alongside manual organization; it must not stall useful manual tools or become an assumed approved capability.

The companion experiment can overlap manual review work after live imports pass. For every material decision, identify the paying-user hypothesis, useful outcome, retention/acquisition effect, operating and support costs, API capacity, and maintenance/platform constraints. Keep prices and revenue projections provisional until tested. A shared backend and entitlement model should serve both clients; do not introduce a second account system or broad CORS exceptions to accelerate the extension.

## First delivery slice

Build complete, read-only import of an owned playlist on a supported baseline.

Implementation status, October 30: the code and automated fixture verification are implemented; live setup and real-account acceptance are outstanding. Follow [the implementation guide](library-import-implementation.md) for the current setup and test evidence. The checklist below remains the acceptance specification.

1. Define connection, playlist, video and membership records; distinguish added date, video publication date and uploader. Choose storage based on pilot persistence and data-deletion needs; retain Next.js unless a concrete constraint requires changing it.
2. Upgrade dependencies deliberately, pin runtime, configure repeatable checks. Preserve the existing Button nowrap edit and known visual choices.
3. Implement OAuth read access and a small playlist chooser, with explicit active account/channel and reconnect states. Tokens stay server-side and are protected at rest; validate OAuth state and server session ownership.
4. Import all pages with visible progress, cancellation and resumability. Bind each response/page token to its import and playlist identity. Use a complete/partial/error state rather than implying the first 50 entries are the library.
5. Preserve every membership, including duplicates and unavailable items. Separate verified status from unknown/unfetchable status. Cross-playlist overlap is not automatically clutter.
6. Provide search and basic filters with correct metadata and an inspectable unavailable-items category. No automatic source removal.
7. Verify with fixtures for 0, 50, 51 and 1,000 entries, duplicate memberships, missing video metadata, interrupted import, expired tokens and switching playlists mid-request. Then test one real owned playlist with the user's authorized account connection.

Done means counts reconcile with the fetched membership pages, reload preserves the pilot library, incomplete results are labeled, and disconnect/delete has a defined lifecycle. Choosing a database or adding OAuth buttons alone is not done.

## Data and execution design

Suggested entities: `Connection`, `Playlist`, `Video`, `PlaylistItem`, `ImportJob`, `ChangePlan`, `Operation` and `UserDecision`. Keep retained data minimal and refreshable. This is a design recommendation, not implemented schema.

`PlaylistItem` must retain its YouTube membership ID, playlist ID, video ID and position; video ID alone cannot identify which duplicate occurrence to remove. Use `videoOwnerChannelTitle` for uploader, `snippet.publishedAt` for added date, and `contentDetails.videoPublishedAt` or video metadata for publication date. [Official resource schema](https://developers.google.com/youtube/v3/docs/playlistItems).

A change plan should include source memberships, target playlist and visibility, proposed action, reason/evidence, protected items, source revision/freshness, estimated quota, approval state and per-operation outcomes. Previewing a plan performs no write. Applying it rechecks account permissions and source state.

A move is an insertion followed by a separate deletion. Verify the destination before removing the source; persist progress between steps. On timeout, reconcile actual state before retrying. A whole job can partially succeed. Do not advertise atomic bulk edits or guaranteed undo: restoration is a compensating API operation and may fail when a video becomes unavailable.

## Platform constraints

Owned/private playlist access requires OAuth; the current API-key implementation cannot provide the intended account workflow. Ordinary playlist creation and membership insertion/removal/reordering are supported. [Owned-playlist discovery](https://developers.google.com/youtube/v3/docs/playlists/list), [create](https://developers.google.com/youtube/v3/docs/playlists/insert), [insert](https://developers.google.com/youtube/v3/docs/playlistItems/insert), [delete](https://developers.google.com/youtube/v3/docs/playlistItems/delete), [reorder](https://developers.google.com/youtube/v3/docs/playlistItems/update).

Watch Later/history retrieval is unsupported; do not promise watched/unwatched classification from these endpoints. This does not block the confirmed initial audience of ordinary-playlist owners. [Playlist item errors](https://developers.google.com/youtube/v3/docs/playlistItems/list), [deprecation history](https://developers.google.com/youtube/v3/revision_history#september-9,-2020).

Quota is shared across the API project. The documented default ordinary-operation budget is 10,000 units/day; actual Cloud project allocation was not inspected. At current documented prices, reading 1,000 entries costs about 20 list calls/units before enrichment, creating a playlist plus copying 100 entries costs 5,050 units, and moving 100 into an existing playlist costs 10,000 units before reads. Reserve quota for verification/recovery, enforce per-user and global budgets, and avoid unlimited promises. [Quota overview](https://developers.google.com/youtube/v3/getting-started) and the method references above.

Request the minimum scope needed at each stage; add write authorization when a usable write workflow exists. External testing refresh tokens generally expire after seven days, so reconnection belongs in the pilot. Public release may require OAuth verification, verified domains, privacy documentation and a scope demonstration. [OAuth readiness](https://developers.google.com/identity/protocols/oauth2/production-readiness/sensitive-scope-verification), [OAuth token lifecycle](https://developers.google.com/identity/protocols/oauth2).

Ordinary stored API metadata generally needs refresh/deletion within 30 days. Policy also specifies deletion duties following user requests or revocation. Build these into storage/jobs. Scraping and downloading audiovisual content have explicit restrictions; existing unofficial captions and external audio fallback are unresolved launch dependencies. AI-derived data has broad restrictions that require a specific assessment, not an assumption that all AI is allowed or all AI is banned. [YouTube policies](https://developers.google.com/youtube/terms/developer-policies), [policy guide](https://developers.google.com/youtube/terms/developer-policies-guide). Review scoped-data transfers to any AI provider against [Google's User Data Policy](https://developers.google.com/terms/api-services-user-data-policy).

The official captions-download API requires permission to edit the video; owning the containing playlist is insufficient. Do not base the first milestone on universal caption access. [Caption download requirements](https://developers.google.com/youtube/v3/docs/captions/download).

## AI feature brief

Example future interaction: “Organize this playlist around current frontend development. Keep foundational tutorials. Suggest groups and flag possible outdated framework-specific material.”

The user defines relevance. A 2018 foundational lecture can remain useful; a recent video can be irrelevant. Distinguish date filters from obsolescence claims. Missing captions, vague titles or unavailable metadata should yield uncertainty, not a removal verdict.

Start with topic-group proposals and user-defined rules once the data use is cleared. Use synthetic or explicitly provided appropriate material for initial prototypes. Do not send private library data to a model until the processing flow and disclosure are resolved. Evaluate suggestions against a manually labeled sample, including evergreen old content and ambiguous videos. Treat video descriptions/transcripts as untrusted input; model output must match allowed item IDs/actions and pass application validation.

Show rationale and the evidence actually used. Never imply the model watched a video when it only saw metadata. Users can rename groups, move items, protect videos and reject suggestions. Rejections persist through reruns. Proposed removals remain unchecked until reviewed; the application, not the model, executes approved operations.

## Existing Linear reconciliation

Live checked October 2: [project](https://linear.app/imf-projects/project/youtube-playlist-searcher-1e464da6ac84) is Hold, target date absent, no milestones. All eight issues remain Backlog. Historical `START-*` identifiers now resolve in the current project as `IMF-*`. Existing May/June issue due dates are stale planning artifacts, not new commitments.

| Issue | Repository assessment | Proposed treatment |
| --- | --- | --- |
| IMF-49 search reliability | Partial; parser improved, pagination identity/empty-state problems remain | Continue with concrete remaining cases |
| IMF-50 API hardening | Most listed work implemented; current success-path test absent, older live smoke recorded | Verify acceptance and close only after the remaining evidence check; track cost/rate limits separately |
| IMF-51 transcript modal | Partial; errors/highlighting/scroll improved; seek/accessibility/time issues remain | Fix misleading affordance and reliability, then keep secondary to management |
| IMF-52 waitlist persistence | Still file-backed | Replace or disable before public signup |
| IMF-53 operating README | Still largely scaffold | Rewrite setup guide, link this PM brief; do not claim this issue is done by adding a roadmap |
| IMF-54 utility/API tests | Current tests substantially satisfy original narrow criteria | Candidate to close after final issue acceptance review; create distinct integration/import/write tests |
| IMF-55 positioning | Unimplemented promises and unattributed testimonials remain | Elevate accurate copy as release blocker |
| IMF-56 deployment | Not verified for release | Retain; add supported baseline, privacy, quotas and monitoring |

No Linear statuses, descriptions, due dates or assignments were changed by this review. Proposed new work packages: account connection/data lifecycle; complete import and metadata model; review/selection workspace; quota-aware copy jobs; verified move/removal/recovery; AI policy and evaluation spike; pilot instrumentation and beta readiness. Reuse existing issues where scope matches instead of duplicating them.

## Validation and opportunity backlog

Use Will's actual workflow first: observe a baseline manual organization task, perform a comparable task in the app, then check whether the resulting playlists remain useful. Record task completion, time spent, import completeness, unexpected changes, review burden and return use. Do not log private titles or transcripts into general analytics by default.

Proposed small beta: five people with substantial ordinary playlists. Proposed decision signal: at least three complete a useful organization task and return for another session within two weeks; zero unapproved writes; all partial failures accounted for. These are initial decision thresholds, not statistical validation or measured results. Interview failures as well as successes. Test willingness to pay through concrete recent behavior and explicit pricing conversations; prior search-volume estimates do not establish demand for this workflow.

Prioritize next: duplicate membership review, unavailable-entry inspection, useful date/creator filters, the Chrome side-panel experiment, bulk copy into new playlists, and later reviewed moves/removals. Evaluate saved user rules and recurring library maintenance as potential paid value. Later opportunities: AI grouping, user-defined relevance suggestions, cross-playlist search, metadata export subject to policy. Defer transcript-wide indexing, semantic Q&A, Obsidian export, teams, sentiment and channel import until there is evidence they improve the core workflow and commercial prospects. Directly injected YouTube controls require a separate approval and maintenance decision.
