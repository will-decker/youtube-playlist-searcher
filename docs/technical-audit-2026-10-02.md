# Technical audit — October 2, 2026

This is an evidence-bounded onboarding audit of the existing application. Repository and installed dependency code were inspected, all ten Git commits were reviewed, and the checks below were run. No application source, dependency, configuration, secret, or signup data was changed. This document is the only file added by this audit.

## Baseline and architecture

- HEAD: `415247c` (`chore: remove hero decorative shapes`, July 2, 2026). The preceding major changes were `1c7f6f2` (playlist/transcript hardening, July 1, 2026) and `2bc33c4` (redesigned search app, May 13, 2026). Earlier commits established playlist search and pagination in 2023.
- Preexisting working-tree change: `components/Button.js`, one added `whitespace-nowrap` utility. Preserved throughout the review.
- Next.js Pages Router 13.4.2, React 18.2.0, Tailwind 3.3.2, JavaScript with CommonJS utility modules. OpenAI SDK and `youtube-transcript` supply optional transcription and public-caption retrieval. See `package.json:12`.
- `/` is a marketing/waitlist page; `/search` is the application. API routes are `/api/playlist`, `/api/transcript`, and `/api/waitlist`.
- Playlist lookup proxies YouTube `playlistItems.list` using a server API key, requesting 50 items per page. Input parsing and several upstream error cases are handled. See `lib/playlistApi.js:21`, `lib/playlistApi.js:67`.
- Search filters the videos already loaded into React state by title, description, and a channel field. Additional pages require Load More. There is no durable or cross-playlist index. See `pages/search.js:19`, `pages/search.js:44`, `pages/search.js:58`, `lib/filterVisibleVideos.js:1`.
- Opening a video retrieves its transcript separately. Public captions are attempted first; optional OpenAI fallback requires an independently configured audio URL service. See `components/VideoModal.js:13`, `lib/transcriptPipeline.js:124`.
- Installed `youtube-transcript` 1.3.1 uses an InnerTube Android client context and then web-page scraping. This is not an official YouTube captions API integration. See `node_modules/youtube-transcript/dist/commonjs/index.js`.
- Waitlist signup writes a JSON file synchronously under `data/`. No database or email-delivery implementation was found.
- No OAuth/account model, persistent library, background jobs, playlist mutation, export, actual billing, team functionality, analytics/error monitoring, or CI definitions were found in this repository.

## Checks and limits

| Check | Observed result |
| --- | --- |
| `npm test` | Passed: 16 tests, zero failures. |
| `npm run build` | Passed: landing/search pages and three API routes compiled. |
| Build warnings | Google Fonts stylesheet download failed, so font optimization was skipped; Browserslist data was outdated. |
| Installed runtime | Node v25.4.0; no pinned Node version found. |
| Git state after checks | Only the preexisting `components/Button.js` modification remained, before this document was added. |

The tests cover utility parsing/filtering, mocked playlist failure responses, and mocked transcript branches. They do not establish real YouTube availability, real OpenAI transcription, browser behavior, successful pagination, production waitlist durability, account integration, or playlist management. The successful build does not substitute for configured linting; no ESLint dependency/configuration was found. No external API or paid calls were made for this technical audit, and environment secret contents were not read. The build loaded local environment files through Next.js without exposing their contents.

Two narrowly scoped, in-memory probes reproduced the title-filter and timestamp defects below. They did not modify application files or contact external services.

## Prioritized findings

### Release blocker: landing-page claims exceed implemented capability

`components/FeatureGrid.js:10` advertises cross-playlist/Watch Later search, new-playlist and CSV export, duration/date/view/sentiment filters, local privacy, and teams. These features are absent. The browser-indexing claim is misleading: there is no persistent index and transcript/audio processing runs server-side. `components/Hero.js:11` claims full-text search across entire playlist history, while the app searches loaded metadata and individual opened-video transcripts separately.

`components/TestimonialCard.js:4` contains attributed, hard-coded testimonials and relative dates without provenance in the repository. `components/PricingCard.js:49` promises a welcome pack, unlimited indexing, and cross-playlist sync, although signup only writes a JSON record. Before public launch, replace unsupported claims with accurate capability descriptions, clearly identify proposed features, and verify testimonial provenance.

### High: public endpoints can consume shared quota and potentially paid transcription

`lib/playlistApi.js:89` invokes YouTube with the server key without authentication, rate limits, or a shared cache. `pages/api/transcript.js:3` accepts any nonempty string, does not restrict HTTP method, and can invoke paid fallback when configured. No budget, concurrency, or per-user entitlement checks were found.

`lib/transcriptPipeline.js:95` downloads audio and buffers its entire body before transcription without explicit byte/duration limits or timeouts. Every modal opening requests a transcript again (`components/VideoModal.js:13`); there is no application cache or deduplication. React Strict Mode may also duplicate development effects. Keep paid fallback disabled until the audio source, allowed use, cost limits, and operational behavior are established. Add endpoint validation, bounded requests, caching, and cost controls before public exposure.

This is a conditional deployment risk; the audit did not inspect secret configuration or establish whether the paid fallback is enabled anywhere.

### High: supported framework baseline is required

Next.js is pinned to 13.4.2 (`package.json:14`). The current official [Next.js support policy](https://nextjs.org/support-policy) lists 13.x as unsupported. Upgrade to an appropriate supported release and pin a supported runtime before public deployment. This finding does not allege that a particular exploit applies to this application; that requires a separate current dependency and deployment review.

### High: waitlist persistence is not production-ready

`pages/api/waitlist.js:16` writes to `process.cwd()/data/waitlist.json`. This can fail or lose data on read-only or ephemeral deployment filesystems and is not shared storage across instances. Read/modify/write behavior can race across processes; corrupt JSON is silently replaced with an empty list. Validation calls `.includes('@')` without ensuring a string and sits outside the error-handling block (`pages/api/waitlist.js:9`). UI failures are console-only (`components/PricingCard.js:23`).

`data/waitlist.json` is tracked and contained one record with email/timestamp fields at inspection. Its email value was not displayed. Replace signup persistence with durable storage, show errors and submission progress, and prevent real signup data from being committed to Git.

### High product gap: library management is new implementation work

The current prototype inspects a supplied accessible playlist. It does not connect a user account or manage that user's library. OAuth, a persistent playlist/membership model, full synchronization, quota-aware jobs, and safe mutations are foundational work. Keep playlist item IDs (membership identity) distinct from video IDs (content identity); this matters for duplicates, moves, removals, and recovery.

### Medium: pagination is bound to mutable input rather than the loaded playlist

`pages/search.js:61` reparses the current input when Load More is clicked. Editing the field after loading playlist A can request playlist B with A's page token. Persist the identity associated with loaded results, reset pagination atomically, and discard/cancel responses from stale requests. A failed main lookup also leaves the previous token in state (`pages/search.js:50`), although clearing results hides the control.

### Medium: legitimate videos are hidden by title substring checks

`lib/filterVisibleVideos.js:13` excludes every title containing “deleted video” or “private video.” A local probe confirmed that “How to restore a deleted video” is hidden. Identify unavailable entries explicitly rather than using broad substring exclusion. For the proposed cleanup product, unavailable entries should be visible as review candidates instead of silently disappearing.

### Medium: channel and date fields have the wrong product meaning

The official [playlist item resource documentation](https://developers.google.com/youtube/v3/docs/playlistItems) defines `snippet.publishedAt` as the time the item was added to the playlist; it is not the video's upload date. It also provides `videoOwnerChannelTitle` for the uploading channel, whereas `channelTitle` identifies the playlist owner.

The app displays/searches `snippet.channelTitle` (`pages/search.js:177`, `lib/filterVisibleVideos.js:7`) and displays the item's `publishedAt` without clarifying that it is the added date (`components/VideoModal.js:96`). Use the correct uploader field and label date semantics explicitly. Fetch appropriate video metadata if upload age becomes a cleanup criterion.

### Medium: transcript timestamp normalization guesses units incorrectly

`lib/transcriptPipeline.js:18` assumes a cue uses milliseconds whenever its duration exceeds 100. The installed transcript package really can return milliseconds from srv3 XML and seconds from classic XML, but per-cue duration is not a reliable discriminator.

Local probes reproduced both failures: seconds offset 600/duration 101 becomes offset 0/duration 0; millisecond offset 61000/duration 80 remains 61000 seconds. Normalize using an explicit source-format/unit contract. See installed parser at `node_modules/youtube-transcript/dist/commonjs/index.js:195` and existing tests in `test/transcriptPipeline.test.js:10`.

### Medium: timestamp seeking and timed AI fallback are incomplete

Transcript rows look clickable but their click handler is a stub (`components/VideoModal.js:153`). OpenAI fallback converts the entire transcript into one block at offset/duration zero (`lib/transcriptPipeline.js:81`, `lib/transcriptPipeline.js:164`). Accurate “find exactly when” behavior requires timed segments and working playback seeking; it is not delivered by the current fallback.

### Medium: accessibility gaps affect core workflows

The video modal lacks dialog semantics, focus trapping/restoration, Escape handling, and body scroll locking (`components/VideoModal.js:68`). Images/headings act as clickable div/h2 elements (`pages/search.js:155`, `pages/search.js:170`), and search inputs rely on placeholders rather than labels. Include keyboard navigation and modal behavior in browser acceptance checks.

## Recommended engineering sequence

1. Stabilize the prototype: supported dependency/runtime baseline; truthful marketing; safe endpoint limits; durable waitlist or paused signup; pagination identity; accurate metadata/unavailable states; and a small browser smoke suite with fixture APIs.
2. Deliver a read-only connected-library slice: OAuth feasibility confirmed against current platform rules, complete import of supported ordinary playlists, persistent membership data, and search across the user's real library. Validate on the owner's actual library before paid plans.
3. Introduce reviewable cleanup/grouping suggestions with reasons and keep/remove/move choices, subject to platform-policy feasibility. User intent and metadata can establish an initial baseline before transcript-dependent AI processing.
4. Add explicit apply actions with an operation log, idempotent/retryable behavior, partial-failure reporting, and the recovery the platform actually permits. AI should recommend; deletion should not follow automatically from guessed relevance.

Product roadmap, session history, market feasibility, and scope decisions are maintained separately by the lead project review. This audit does not authorize deployment, paid transcription, data deletion, or changes to any YouTube account.
