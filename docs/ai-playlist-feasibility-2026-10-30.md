**AI playlist organization — feasibility review, October 30, 2026**

**Assessment: technically feasible, with a reusable Next.js foundation and substantial new playlist-management work.** OpenAI's Decisions API is a plausible classifier for a reviewed cleanup workflow. The larger dependencies are complete and accurate imports, account authorization, a permitted AI data flow, evidence for obsolescence, and reliable execution of approved changes. This assessment assumes “Decisions API” means OpenAI's API.

The existing project brief prioritizes organizing ordinary playlists the user owns. This review preserves that direction and proposes bringing an AI evaluation experiment forward alongside the import work. It does not establish model quality on the user's library or authorize production rollout.

**Current code and findings**

| Priority | Finding and evidence | Effect on the proposed features |
| --- | --- | --- |
| Foundation | `lib/playlistApi.js:21` reads `playlistItems` with an API key, `part=snippet`, and 50 results per page. There are no OAuth/session, persistent-library, or mutation modules. | Owned/private library access and editing need new server-side account and playlist services. |
| High | `pages/search.js:61` reads the editable input again for Load More instead of preserving the identity of the loaded playlist. | Editing the input can combine one playlist's identity with another playlist's pagination token. Bind every page and response to an import job; discard stale responses. |
| High | `lib/filterVisibleVideos.js:13` excludes titles containing “deleted video” or “private video.” A local probe hid “How to recover a deleted video.” | Preserve unavailable memberships and show them for review. Do not infer availability from title substrings, or infer deletion from a failed metadata request. |
| High | `components/VideoModal.js:96` displays the membership's `snippet.publishedAt`; `pages/search.js:177` and `lib/filterVisibleVideos.js:7` use `snippet.channelTitle`. | Freshness analysis needs the video's publication date; creator filters need the uploading channel. Current fields have different meanings. |
| High before public AI access | `pages/api/transcript.js:3` is unauthenticated; `lib/transcriptPipeline.js:95` can download a complete audio file and invoke paid transcription when configured. There are no application limits, cache, timeout, or job budget in this path. | Do not reuse this as an unrestricted bulk-analysis endpoint. Add authenticated ownership checks, bounded inputs/downloads, concurrency limits, and spend budgets. The paid fallback was not exercised. |
| Medium | `lib/transcriptPipeline.js:20` infers milliseconds from cue duration. Local probes converted a 600-second offset to zero and left a 61,000-millisecond offset at 61,000 seconds. The fallback returns one untimed block; modal seeking at `components/VideoModal.js:154` is a stub. | Timestamp evidence cannot yet support reliable “review this passage” links. Use explicit source units and distinguish untimed evidence. |
| Foundation | `package.json:14` pins Next.js 13.4.2. The installed OpenAI package is 6.37.0 and a local client inspection returns `undefined` for `client.decisions?.create`. | Upgrade to a supported framework/runtime baseline. Upgrade the SDK deliberately or implement a small REST adapter for Decisions. Existing OpenAI use is transcription only. |

YouTube defines membership `publishedAt` as the added date, `videoOwnerChannelTitle` as the uploader, and `contentDetails.videoPublishedAt` as the video's publication time. Retain the membership ID separately from the video ID: duplicate occurrences need independent identities. The current UI's object spread already preserves the membership ID; formalize it rather than replacing it. [Playlist item schema](https://developers.google.com/youtube/data/reference/rest/v3/playlistItems).

Next.js 13 is outside the current support policy. A framework upgrade does not require rebuilding this product in another stack. The small Pages Router application, server-side API boundary, input parsing, error handling, and testable helper modules are reusable. [Next.js support policy](https://nextjs.org/support-policy).

**Feature fit**

| Feature | Recommended mechanism | Evidence/limitations |
| --- | --- | --- |
| Sort by title, uploader, publication date, added date, or duration | Deterministic application code; enrich missing fields | Preview locally first; saving the order is a separate YouTube write job. |
| Exact duplicate membership review | Compare video IDs, preserve membership IDs | Repeated occurrences and overlap across different playlists can be intentional. |
| Review unavailable entries | Import all memberships and record verified or unknown availability | Private, deleted, region-restricted, and temporarily unfetchable are not interchangeable. |
| Group videos by topic or learning level | User-approved categories, then Decisions classification | Include “other” and “insufficient evidence”; make groups editable. |
| Flag irrelevant content | Decisions against the user's stated playlist purpose and exclusions | Relevance is personal. Retain keep/protect choices and rejected suggestions. |
| Find possibly obsolete tutorials | Extract the specific tool/version/claim, retrieve dated authoritative evidence, then classify | A publication date or model recollection does not prove obsolescence. |
| Suggest category names, playlist titles, or explanations | A generative model through Responses with a validated output schema | Show the evidence used; explanations must not invent support for a classification. |
| Reorder, rename, copy, move, or remove items | Authorized YouTube operations executed by application code | The model proposes; the user reviews; the server validates and executes the approved plan. |

**Where Decisions fits**

Official documentation currently describes Decisions as generally available, using `POST /v1/decisions` with `gpt-6-luna`. It accepts text, images, and JSON, and returns predicates, choices, or rubric scores. Written explanations and custom extracted objects belong in Responses with Structured Outputs. [Decisions guide](https://developers.openai.com/api/docs/guides/decisions).

Proposed questions for one video are separate: “Is the evidence sufficient?”, “Does it fit this playlist's stated purpose?”, “Which approved topic fits best?”, and “Does the supplied current reference contradict the method taught?” Do not ask only “Should this video be deleted?” These are proposed application rubrics, not measured model capabilities.

Use stable question names mapped to known membership IDs. The endpoint supports up to 400 questions about shared input, not 400 independent playlist imports. Start with small bounded requests, validate every answer, and route refusals, missing answers, weak evidence, or ambiguous distributions to review. [Create decision reference](https://developers.openai.com/api/reference/resources/decisions/methods/create).

Use labeled examples to calibrate review thresholds; a model probability is not observed accuracy on this library. Cache only within an appropriate user/data boundary, keyed by evidence, playlist purpose, taxonomy, rubric, and model version. A changed purpose or stale reference must invalidate the assessment.

For obsolescence, distinguish four outcomes: evidence of supersession, version-specific but still useful, evergreen/foundational, and unknown. For example, a tutorial's title might identify an older framework version, while the user explicitly wants to maintain a project on that version. That is context to retain, not automatic removal evidence. Store the current source URL, date checked, supported claim, and the video's evidence. Responses can support retrieval through web search, but the application must validate that the cited source actually supports the claim. [Web search documentation](https://developers.openai.com/api/docs/guides/tools-web-search).

**Platform feasibility and unresolved dependencies**

YouTube supports listing an authenticated user's owned playlists, editing playlist title/description/privacy, creating playlists, and inserting, removing, or reordering memberships. These operations require the appropriate authorization. Start with read access and add write scope when the review/apply workflow is ready. [Owned playlists](https://developers.google.com/youtube/data/reference/rest/v3/playlists/list), [playlist edits](https://developers.google.com/youtube/data/reference/rest/v3/playlists/update), [reordering](https://developers.google.com/youtube/data/reference/rest/v3/playlistItems/update).

YouTube's general policy restricts creating derived data from API Data. Its additional policy explicitly describes content categorization/tagging under a conditional analytics arrangement; the general policy describes eligibility for audited developers with an approved use case. This suggests a route worth investigating, not proof that this app already qualifies. Establish the exact applicable terms and provider data flow before processing live API data with AI. [Developer policies](https://developers.google.com/youtube/terms/developer-policies), [additional derived-data policy](https://developers.google.com/youtube/terms/derived-metrics-policy).

Document what account data is sent to the model, why, its retention, and disconnect/deletion behavior. User consent alone does not waive provider restrictions. Test the classifier first with synthetic material or independently supplied material whose processing rights are established. [Google API Services User Data Policy](https://developers.google.com/terms/api-services-user-data-policy).

Official caption download requires permission to edit the video; owning a playlist containing it is insufficient. The current unofficial caption dependency and external audio fallback do not establish a dependable, permitted way to analyze every video's full content. Build an explicitly metadata-based audit first, and use rights-cleared transcripts where available. [Caption download requirements](https://developers.google.com/youtube/data/reference/rest/v3/captions/download).

Bulk writes need a quota budget. At documented rates, each membership insert, delete, or reorder costs 50 units; creating a playlist costs another 50. Creating a destination and copying 100 entries therefore costs 5,050 units before verification. Moving 100 entries into an existing destination costs 10,000 before reads, retries, or recovery. These are arithmetic estimates, not measured usage. [Insert](https://developers.google.com/youtube/data/reference/rest/v3/playlistItems/insert), [delete](https://developers.google.com/youtube/data/reference/rest/v3/playlistItems/delete), [create playlist](https://developers.google.com/youtube/data/reference/rest/v3/playlists/insert).

The documented default pool for ordinary endpoints is 10,000 units/day across the API project. Actual project allocation and OpenAI account access/pricing were not inspected. Sorting a local preview does not consume write quota; applying it does. Show the estimated operation count before applying changes and reserve capacity for verification. [YouTube quota overview](https://developers.google.com/youtube/data/getting-started).

**Proposed implementation**

Keep the UI and API layer in Next.js. Add durable storage and a resumable job runner; a separate microservice and vector database are unnecessary for the first audit. Proposed entities:

| Record | Required purpose |
| --- | --- |
| Connection | User/channel identity, protected server-side tokens, scopes, revocation state |
| Playlist and PlaylistItem | Source playlist, exact membership identity, video identity, position, added date, snapshot/freshness |
| VideoEvidence | Actual uploader, publication date, duration if fetched, availability, evidence source, content hash, fetched time |
| ImportJob and AnalysisJob | Completion status, cursor, cancellation, retry state, bounded work and usage |
| Assessment and UserDecision | Purpose/rubric/model version, evidence references, classifications, uncertainty, keep/protect/reject choices |
| ChangePlan and Operation | Exact before/after proposal, approval, expected source state, per-item execution and verification outcomes |

Import every page before claiming a complete audit; expose partial results as partial. Preserve duplicates and unavailable entries. Treat descriptions, transcripts, and retrieved web pages as untrusted content; none may override user instructions or choose API operations. Keep Google credentials out of model inputs. Validate output IDs and labels against the imported snapshot.

The review workspace should let the user state a purpose, inspect topic groups and flagged items, protect videos, change classifications, and preview the resulting order/destinations. Show whether an assessment used metadata, a transcript, or current references. Persist overrides across reruns. Avoid labeling a video “outdated” when the evidence only establishes age.

An approved change plan is immutable; changing it requires a new review. Before execution, recheck ownership and source memberships. Serialize operations that affect positions within a playlist. For moves, insert and verify destination membership before deleting the exact source membership. Reconcile timeouts before retrying inserts to avoid duplicates. Capture partial success and stop when quota is insufficient. Restoration is a best-effort compensating operation, not guaranteed undo. Playlist metadata updates must preserve fields the user did not change.

**Recommended delivery order**

1. **Reliable import:** upgrade the supported baseline, add OAuth and persistence, fix pagination/metadata/availability, and prove complete imports. Acceptance cases include 0/50/51/1,000 entries, duplicate memberships, missing video metadata, switching playlists, token expiry, and interrupted imports.
2. **Playlist Audit workspace:** basic sorting and duplicate/unavailable review, purpose input, saved keep decisions, and a Decisions adapter behind a feature flag. Run the initial AI evaluation on permitted fixtures while resolving the live-data policy path. This moves AI learning earlier than the existing roadmap without making editing depend on unproven analysis.
3. **Reviewed editing:** deliver bounded copy to a new private playlist, then reorder/rename and reviewed removals/moves, with operation logs and recovery. Verify against a disposable owned playlist before the main library.
4. **Evidence-backed freshness analysis:** add version/claim extraction, current-reference retrieval, rights-cleared transcript evidence, and re-analysis when evidence or user goals change.

For an initial quality experiment, label about 100 representative examples, reserve a held-out subset, and compare rules, Decisions, and a structured Responses baseline. Include old evergreen videos, recent irrelevant videos, ambiguous titles, unavailable content, different languages, malicious description text, and version-specific material the user wants to retain. Measure precision of removal suggestions, missed useful content, abstention, user overrides, cost, latency, and review time. Give false removal suggestions the highest penalty. Choose launch thresholds from those results; no quality claim or automatic removal threshold is established by this review.

**Verification and scope**

Reviewed the current working tree at commit `415247c`, including existing local project documents and the modified Button component. `npm test` passed 16/16; `npm run build` passed with Google-font download and outdated Browserslist warnings. Existing tests cover helper logic and mocked flows; they do not validate OAuth, live Decisions quality, complete imports, or write recovery. Local non-network probes reproduced the title-filter and timestamp defects and confirmed the installed SDK lacks a Decisions method.

This review added only this assessment document. Existing changes were preserved. No live playlist changes, paid model/transcription calls, dependency upgrades, deployment, or remote project edits were performed. Browser behavior was not revalidated in this review.
