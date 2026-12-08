# YouTube Playlist Searcher — project brief

Updated November 3, 2026. Owner: Will. Working product name in the UI: VidList Pro. The October 2 baseline is retained below as historical context.

November 3 update: Will chose short focused sessions plus batch Keep review for large playlists. The workspace now separates attention and Keep queues, provides a ten-decision progress checkpoint, and saves criteria independently for each playlist. An optional AI scan samples up to 24 unprotected entries and proposes three directions; choosing a proposal creates an editable draft. The hard-coded Framer reviewer is replaced with purpose-driven instructions. Old results with incompatible criteria cannot be approved until regenerated. Existing decisions and protection are preserved. See [implementation and verification](docs/ai-review-implementation.md).

November 1 update: AI-assisted review is implemented for the local pilot, using the existing OpenAI key as authorized. Suggestions include explanations, exact metadata evidence, and relevant Framer documentation. Approval is explicit; protection and intervening manual changes are enforced on the server. The initial live run skipped all 642 protected Framer memberships without provider calls. Will then explicitly authorized clearing protection from all 642 entries and reviewing the full playlist. All generated decisions remain proposals until approved. See [AI review implementation and evidence](docs/ai-review-implementation.md) for the live result and limitations.

October 31 update: the review workspace is implemented on the live Framer snapshot. It adds server-side sorting and combined filters, selection across pages or all matches, and saved membership-specific Keep / protect, Review later, and Removal candidate decisions. Protection cannot be overwritten by another bulk decision; it must be explicitly cleared. Reviews survive snapshot replacement, and concurrent or stale saves are rejected. This slice stores user decisions without editing YouTube playlists. Next delivery is a reviewed, quota-bounded copy workflow.

Implementation update, October 30, 2026: Will selected staged modernization with Next.js 16, TypeScript, and PostgreSQL. The connected-library code, read-only Google OAuth, database migrations, resumable imports, verification pass, metadata fixes, and library UI are implemented. A dedicated Supabase project is configured, real Google consent succeeded for the `dubtek` channel, and discovery returned 80 owned playlists across two pages. Private playlists with 64 and 642 entries imported completely and passed a second verification traversal; the larger job finished with the library tab closed. Live token renewal and encrypted token storage also passed. See [implementation and setup](docs/library-import-implementation.md). The original October 2 baseline and planning record below are retained as historical context.

## Direction

**Help people clean up and organize the YouTube playlists they already own.**

Will confirmed that cleanup/organization is the first priority and that his backlog lives primarily in regular, self-created YouTube playlists. This takes priority over the older transcript-search positioning recommendations. Search remains useful within the organization workflow; a universal transcript index is not a prerequisite for the first useful product.

Proposed product promise: **Find, clean up, and reorganize your saved YouTube videos, with a review step before changes.** This is a target outcome, not a description of the current release.

First customer hypothesis: people with large, self-created learning, tutorial, research, or interest playlists who repeatedly postpone organizing them. Will is the initial pilot user. Wider demand and willingness to pay remain unproven.

Will also requested that future decisions consider eventual monetization and the competitive value of a Chrome extension. Evaluate features and architecture against user value, repeat use, willingness to pay, acquisition friction, operating cost, quota capacity, platform eligibility, and maintenance. Recommended product shape: one web workspace plus a Chrome side-panel companion sharing the same backend and eventual subscription. Direct modification of YouTube's interface is a separate approval-dependent option. Pricing and paid demand remain hypotheses. See [extension and monetization strategy](docs/extension-and-monetization-strategy-2026-10-30.md).

## Historical baseline — October 2

This is a working local search prototype, not yet a playlist manager or production service.

| Area | Verified implementation |
| --- | --- |
| Playlist loading | Paste one accessible playlist URL/ID; fetch 50 entries at a time; manually load further pages |
| Search | Filter loaded titles, descriptions, and a channel field; no complete-library or cross-video transcript search |
| Video detail | Embedded player and individual-video transcript search; transcript row seeking remains a stub |
| Transcripts | Unofficial public-caption dependency; optional OpenAI audio transcription path, dependent on an external audio source |
| Waitlist | Local JSON file storage; unsuitable as a production persistence mechanism |
| Reliability | Shared playlist parser, API error handling, escaped search highlighting, 16 passing unit tests |
| Missing foundation | OAuth/account connection, persistent library, complete imports, bulk selection, playlist writes, job tracking, AI organization |

On October 2 the technical review ran `npm test` (16/16) and `npm run build` (passed, with font-fetch/Browserslist warnings). The lead inspected rendered `/` and `/search`, demo navigation, and invalid-input feedback. These checks do not establish current live YouTube/transcription reliability, paid-fallback success, or production readiness. No real playlist was changed.

The existing Next.js 13.4.2 baseline is unsupported according to the [official support policy](https://nextjs.org/support-policy); select a supported release and pin a supported runtime before public deployment. No particular exploit is asserted by this assessment.

## First useful milestone

**Connect YouTube → choose an owned playlist → import it completely → inspect and select items → preview a new private playlist → approve and apply a bounded copy operation.**

After that works reliably, add reviewed removal and moves. AI can later suggest groups or candidates using a permitted data flow. It must not silently decide that an old video is irrelevant.

Success means Will can finish a real organization task and find the resulting playlist useful again in a later session. A polished landing page or generated AI categories alone does not satisfy this milestone.

## Decisions and boundaries

| Decision | Status |
| --- | --- |
| Cleanup/organization first | Confirmed by Will, October 2 |
| Regular owned playlists first | Confirmed by Will, October 2 |
| Eventual monetization informs product and technical decisions | Confirmed by Will, October 30; validate demand and economics rather than assume revenue |
| Chrome extension as a convenience and competitive opportunity | Requested for consideration by Will, October 30; side-panel companion recommended after live import validation |
| Review every proposed write; preserve protected items | PM recommendation |
| Copy to a private destination before adding source removal | PM recommendation |
| Transcript search remains secondary | PM recommendation reflecting the confirmed priority |
| AI relevance and possible obsolescence | Local metadata-based review implemented November 1; real-playlist quality evaluation and production data-flow eligibility remain outstanding. Topic grouping is future work |
| Database provider | Dedicated Supabase PostgreSQL in will-decker's Org, selected by Will and provisioned for the local pilot |
| Pricing, launch date, web/worker hosting | Undecided; do not treat old pricing or due dates as commitments |
| Visual direction | Retain existing bold black/lime identity for now; calm gray app background and removed hero shapes reflect prior user decisions |

## Start first

**Continue pilot acceptance:** the database, OAuth, complete live imports, background worker, search/pagination, and token renewal are verified. Finish revoked-grant reconnection and disconnect/deletion acceptance, then validate useful manual review and the companion panel against a concrete commercial hypothesis. Preserve correct creator/dates, visible unavailable entries, and reliable pagination. Do not enable playlist mutation until review and recovery are implemented.

The [roadmap](docs/product-roadmap.md) contains the sequence, acceptance criteria and existing Linear mapping. The [technical audit](docs/technical-audit-2026-10-02.md) records engineering findings. The [history and evidence register](docs/project-history-2026-10-02.md) records the reviewed chats and limits of prior research.

## Project management practice

Use this brief for product direction, the roadmap for proposed scope, and [the existing Linear project](https://linear.app/imf-projects/project/youtube-playlist-searcher-1e464da6ac84) for execution once reconciled. Keep one delivery milestone active; capture new feature ideas in the opportunity backlog with the user problem and evidence before promoting them.

For each delivery slice, record the outcome, acceptance evidence, remaining risks and next action. Separate implemented, verified, proposed and blocked work. Advance from personal pilot to a small external beta only after useful repeat use and reliable write behavior. Do not invent launch dates or commitments.

Current Linear snapshot: project **Hold**, no target date or milestones, eight **Backlog** issues `IMF-49` through `IMF-56`. Some descriptions/statuses lag the repository. This review prepared a reconciliation plan without changing remote records.

Repository snapshot before this review: `main` at `415247c`, three commits ahead of the local `origin/main` reference; preexisting uncommitted `components/Button.js` nowrap change. Remote was not fetched, so this does not establish current GitHub state. This review adds planning documentation and preserves application source. No push, deployment, external outreach, account grants or playlist writes were performed.
