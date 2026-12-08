# Project history and evidence register

Review date: October 2, 2026 (America/New_York).

## Coverage

Reviewed all eight discoverable earlier Codex project chats, including the older starter worktree. The live recent-chat list did not reach these older chats, so a narrow read-only query of the local Codex thread index identified project paths; each identified chat was then read through the thread tool, with pagination through the starter chat's earliest turn. A first-record metadata scan of 529 session/archive files found no additional unindexed earlier sessions with this project working directory. No unrelated conversation bodies were needed for that check.

This is complete for the identified local Codex history, not proof that no earlier ChatGPT/Cursor/Claude conversations exist elsewhere. The repository's history reaches back to 2023, while these discoverable Codex chats begin in May 2026. Generated hero images were recorded in the design chat; this review did not establish a selected final concept or inspect all original generated image assets.

Three specialist agents reviewed technical implementation, product/UX, and current platform feasibility. The lead synthesized their evidence with project chats, ten repository commits, source/config/tests, current Linear state, official API documentation and a rendered browser inspection.

## Session register

Titles below use the thread tool's returned titles.

| Chat | ID | Findings and preserved decisions |
| --- | --- | --- |
| Create starter task | `019e1fe2-b9da-7770-acbf-e2e207d57c7f` | Result counts/empty state; URL support/loading queued. Older worktree lacked uncommitted main-checkout redesign. Work was ported into the intended styled app and committed as `2bc33c4`. Historical public-playlist smoke succeeded. |
| Add transcript fallback pipeline | `019e2324-eb1e-7120-980d-256d0d260129` | Updated caption dependency; optional external-audio/OpenAI path; structured states. User confirmed transcripts worked at the time. Modal scroll fixed; user accepted concrete-gray search background. Navigation failure resolved by dev-server restart. |
| Create Linear project | `019e2325-02b0-7af2-8dee-438298bb6881` | Existing project and eight backlog issues created. Original June 12 target is historical; live project now has no target date. Old START identifiers are now IMF identifiers. |
| Redesign hero section | `019e247e-9142-7423-a0df-7f619a44c100` | User liked overall aesthetic, requested more purposeful/playful hero and simpler separate concepts. No verified selected implementation in this review; later shape removal is the latest concrete design instruction. |
| Research Reddit app demand | `019e24a2-020e-7560-a8b8-cbf76566bde1` | Prior assistant synthesized playlist-search, transcript recall and organization pain. Proposed transcript/timestamp/PKM direction and interviews. Evidence was exploratory qualitative demand, not measured adoption. |
| Harden playlist API and parsing | `019e2882-793f-7b82-a17d-882c3edf6015` | Shared parser, early validation, missing config, upstream error handling and tests. Functionality is present in current repo. |
| Research app validation | `019e6128-dc6a-7d52-94f7-6bfa51d3e798` | May keyword/competitor research favored transcript search and timestamp retrieval. Search-volume/CPC and competitor adoption figures were historical claims, not refreshed in this review; no current revenue or willingness-to-pay evidence. |
| Update project status | `019f2053-7dee-7e50-8cd4-483cd1107f79` | July consolidation `1c7f6f2`, regex escaping, reported passing tests/build. Hero shapes removed and committed `415247c`. Later nowrap fix remains uncommitted in Button.js. |

Current conversation explicitly prioritizes cleanup/organization of self-created playlists. This supersedes earlier assistant recommendations that transcript search must lead the product. It does not erase implemented transcript work.

## Evidence strength

| Claim | Evidence status |
| --- | --- |
| Prototype code compiles and helper tests pass | Rechecked this review: 16 tests and production build |
| Landing/demo navigation and invalid-input UI render | Rechecked in local production server browser |
| Public playlist/caption calls worked | Historical May session evidence; not revalidated against external services this turn |
| OpenAI fallback works in production | Not established; configuration scaffold and mocked tests are insufficient |
| Management features exist | Absent in current application code |
| Other people will pay for cleanup | Unproven hypothesis; owner need is directly confirmed |
| Existing marketing testimonials are authentic | No provenance found; do not treat as real evidence |
| Deployment/GitHub is current | Not checked; no remote fetch/deployment inspection performed |
| Linear reflects implementation | Live state is stale relative to code; reconciliation drafted separately |

## Current operating constraints

Framework/runtime support, endpoint cost controls, durable storage, OAuth/private-data lifecycle, YouTube quota and permitted AI/transcript data flows require work before release. The current transcript dependency uses undocumented extraction and the fallback assumes an external audio source. These are distinct from the official playlist-management API capability.

The [technical audit](technical-audit-2026-10-02.md) contains source-level findings and test limitations. The [roadmap](product-roadmap.md) contains the current official platform references, feasibility boundaries and acceptance criteria.

## Git preservation

At review start `main` was `415247c` and three commits ahead of the local `origin/main` reference. `components/Button.js` had one existing `whitespace-nowrap` addition from the prior session. Source was preserved. This review adds project documentation without committing, pushing, modifying Linear, or changing YouTube data.
