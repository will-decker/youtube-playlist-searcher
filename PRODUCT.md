# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Primary users:** People who maintain large, self-created YouTube playlists—typically 100 to 1,000+ saved tutorials, technical references, courses, or research talks—who repeatedly postpone organizing them because YouTube's native playlist interface lazy-loads in small chunks, hides deleted/private slots behind a summary banner, lacks keyword/transcript search, cannot sort by video duration, and offers no rapid triage or safe undo workflow.
- **Secondary users:** Learners, editors, and researchers who want to inspect, time, deduplicate, search, or back up any public or unlisted YouTube playlist immediately in the browser without creating an account or installing a Chrome extension.

## Product Purpose

VidList Pro helps users find, audit, visually triage, and safely reorganize their saved YouTube videos—with an explicit human review step before anything is ever written to YouTube.

Success means a user can turn an overgrown, stale playlist into a clean, verified destination playlist they actually return to in a later session, without risking accidental edits or deletions to their original list.

## Positioning

VidList Pro is a dedicated, cross-browser web workspace built strictly around official YouTube Data API v3 boundaries—**zero Chrome extensions, zero YouTube DOM injection, and zero silent auto-deletion**.

Its differentiating workflow combines:
1. **Zero-friction public diagnostics (`/search` and 7 `/tools/*` utilities)** for immediate runtime, duplicate, unavailable-slot, duration-sort, transcript, and CSV/Markdown inspection.
2. **Keyboard-first Focus Triage (`K` Keep / protect, `L` Review later, `R` Removal candidate, `Space` inline preview, `Z` undo)** structured into 10-decision sprints over durable private-playlist snapshots in `/library`.
3. **Human-in-the-loop AI criteria review** that evaluates playlist-specific goals using metadata only and pairs every proposal with exact quoted metadata evidence and explicit uncertainty—never modifying YouTube or overriding protected items.
4. **Safe verified copy to a new private playlist** that previews an exact quota-bounded change plan, writes only approved items into a brand-new private (or unlisted) destination playlist, and verifies every copied entry while leaving the source playlist completely untouched.

## Operating Context

VidList Pro runs as a hybrid **Next.js 16.5.1** (React 19.3, TypeScript, Tailwind CSS 3.4) web application spanning both Pages Router and App Router, backed by **PostgreSQL (Supabase)**, **Better Auth** (Google OAuth), a supervised **Node 24 LTS background worker** (`npm run worker`), **Harbor SEO** editorial syncing, and **Vercel Web Analytics** (`@vercel/analytics` mounted in both `app/layout.tsx` and `pages/_app.js`).

### Route Architecture

| Surface | Router | Route(s) | Purpose |
|---|---|---|---|
| **Marketing Landing** | Pages Router | `/` (`pages/index.js`) | Value proposition, interactive Focus Triage preview monitor, 3-step pipeline, free tools showcase, feature bento, and Early Access waitlist form (`POST /api/waitlist`). |
| **Free Public Playlist Inspector** | Pages Router | `/search` (`pages/search.js`) | Zero-sign-in public/unlisted playlist search & audit up to 250 items via `/api/playlist`; runtime/duplicate/unavailable telemetry, keyword highlighting, CSV/Markdown export, and `VideoModal` with transcript search & click-to-seek (`/api/transcript`). |
| **Programmatic SEO Tools (7)** | App Router (SSG via `generateStaticParams`) | `/tools` (`app/tools/page.tsx`) & `/tools/[slug]` (`app/tools/[slug]/page.tsx`) | Seven dedicated free utilities defined in `lib/seo-tools.ts` powered by `ToolWidget` with `SoftwareApplication` + `FAQPage` JSON-LD: `youtube-playlist-length-calculator`, `find-duplicate-youtube-playlist-videos`, `find-deleted-youtube-playlist-videos`, `sort-youtube-playlist-by-duration`, `export-youtube-playlist-to-csv`, `search-youtube-playlist-by-keyword`, and `pockettube-alternative-playlist-cleanup`. |
| **Editorial Guides (6 published)** | App Router (`force-dynamic`) | `/guides` (`app/guides/page.tsx`) & `/guides/[slug]` (`app/guides/[slug]/page.tsx`) | Long-form curation playbooks stored in Supabase `seo_page` (RLS enabled), synced via Harbor SEO (`npm run harbor`, `/api/webhooks/harbor`), rendered through strict HTML allowlist sanitizer `lib/sanitize-html.ts` with `Article` JSON-LD and contextual tool bridges. |
| **Connected Private Library** | App Router | `/library` (`app/library/page.tsx`, `app/library/library-client.tsx`) & `/api/library/*` | Invite-only Early Access OAuth workspace (`disallowed` in `app/robots.ts`) with collapsible playlist rail, resumable background imports + verification, 4 review modes (`Focus Triage`, `Visual Grid / Browse`, `AI Batch Grid`, `Verified Copy Plan`), and playlist-scoped AI criteria drawer. |
| **Search Discovery** | App Router | `/sitemap.xml` (`app/sitemap.ts`), `/robots.txt` (`app/robots.ts`) | Dynamic sitemap combining static routes, all 7 tool pages, and all published Supabase guides; blocks crawlers from `/api/` and `/library`. |

## Capabilities and Constraints

### Honest YouTube API Boundaries
- **Public & Unlisted Read-Only (Up to 250 Items Free):** `/search` and all seven `/tools/[slug]` pages read public and unlisted playlists via `/api/playlist` with zero sign-in, loading 50 videos initially and allowing bounded expansion up to **250 items**. Requests are IP rate-limited (`60 requests / 60s`) to protect shared `YOUTUBE_API_KEY` quota.
- **Private Playlists via Invite-Only Early Access OAuth:** Private playlists require signing in with Google inside `/library` via Better Auth (`/api/auth/[...all]`). Access is gated by `LIBRARY_EARLY_ACCESS_ONLY` and `LIBRARY_ALLOWED_EMAILS` while Google OAuth verification and YouTube API quota expand.
- **Read-Only Scope by Default:** Initial Google OAuth requests only `https://www.googleapis.com/auth/youtube.readonly` with encrypted token storage at rest. Opt-in write scope (`https://www.googleapis.com/auth/youtube`) is requested only when a user explicitly chooses to execute a reviewed copy plan.
- **Watch Later Is Blocked by YouTube's Official API:** YouTube's Data API v3 blocks third-party access to the built-in Watch Later (`WL`) playlist for every compliant application. VidList Pro explicitly communicates this boundary and works on all custom public, unlisted, and private playlists a user owns.
- **Zero Chrome Extensions:** VidList Pro runs purely in desktop and mobile web browsers with no extension install and no DOM modification of `youtube.com`.
- **Zero Silent Auto-Deletion & Source Preservation:** Source playlists are never mutated. AI review (`server/ai-review.ts`, OpenAI metadata analysis) never watches videos and never auto-deletes—all outputs are reviewable proposals with quoted metadata evidence, `Keep / protect` entries cannot be overwritten without explicit unprotection, and publishing copies only approved items into a brand-new private (or unlisted) destination playlist (`50` quota units to create + `50` units per inserted item + verification read, capped at `5,000` items per plan) followed by item-by-item destination verification.

### Data Lifecycle, Transcripts & Hosting Constraints
- **30-Day API Metadata Retention:** Cached YouTube API metadata expires after 30 days per retention rules while user decisions (`Keep`, `Later`, `Remove`) and saved playlist criteria persist and automatically reattach upon re-import.
- **One-Click Disconnect & Data Wipe:** Users can revoke Google OAuth access and delete all stored snapshots, decisions, and account records in one step inside `/library`.
- **Transcript Search Path:** `/api/transcript` reads public captions via `youtube-transcript` as the fast path. An optional OpenAI audio transcription fallback (`gpt-4o-mini-transcribe`) runs only when explicitly configured with `TRANSCRIPT_FALLBACK_PROVIDER=openai` and an external `TRANSCRIPT_AUDIO_SOURCE_URL_TEMPLATE`.
- **Background Worker Requirement:** Resumable full-playlist imports, destination copy verification, and metadata retention cleanup require a persistent Node 24 LTS worker process (`npm run worker`) sharing the PostgreSQL database alongside the Next.js server; serverless web hosting alone does not execute background jobs after a browser tab closes.

### Explicitly Undecided Facts
- **Pricing & Monetization:** No public pricing tiers, subscription amounts, or billing integration are committed yet.
- **General Availability Date:** Public self-serve launch timing for `/library` depends on Google OAuth verification and quota expansion; do not state launch dates.
- **Future Companion Extension:** Whether an optional Chrome side-panel companion will ever be built remains deferred until after live web workspace repeat-use validation; the current product ships with zero extensions.

## Brand Commitments

- **Product Name & Domain:** VidList Pro (`vidlistpro.com`).
- **Editorial Voice:** Calm, direct, technically transparent, and utility-first. Explain exact API limits (250-item free window, Watch Later restriction, read-only default, metadata-only AI) plainly instead of using hype or vague promises.
- **Brand Assets on Disk:** Inline SVG `BrandMark` component (`components/SiteHeader.tsx`), 3 hero preview thumbnails (`public/images/hero/design-systems.jpg`, `postgres-indexing.jpg`, `timeline-workflow.jpg`), and 7 editorial guide covers (`public/images/guides/*.jpg`).

## Evidence on Hand

- **Live Codebase & Tests:** Unit and database test suite (`npm test`, PGlite against production SQL migrations `db/001-library.sql` through `db/007-seo-pages.sql`), TypeScript checks (`npm run typecheck`), and Playwright end-to-end suite (`npm run test:e2e`).
- **Pilot Verification Records:** Local pilot OAuth, encrypted token renewal, 80-playlist discovery, complete 64- and 642-entry private imports (including tab-closed background completion), and metadata-only AI review runs documented in `docs/library-import-implementation.md` and `docs/ai-review-implementation.md`.
- **Published Public Content:** 7 statically generated pSEO tools (`lib/seo-tools.ts`) and 6 published editorial guides backed by Supabase `seo_page` + Harbor SEO (`server/harbor.ts`).
- **Absences Not to Fabricate:** No public customer testimonials, no published pricing plans, no third-party press quotes, and no invented user counts or time-saved benchmarks.

## Product Principles

1. **Read-Only by Default, Source Never Edited:** Every public utility and initial library connection inspects data without touching YouTube; publishing always targets a brand-new private copy with explicit user approval and post-write verification.
2. **Honesty Over Platform Hacks:** Operate strictly within official YouTube Data API v3 scopes, quotas, and retention rules—never scrape Watch Later or inject brittle browser scripts into YouTube's DOM.
3. **Human-in-the-Loop Evidence:** AI accelerates triage by quoting exact metadata evidence and flagging uncertainty, never silently deletes videos, and never overrides protected (`Keep / protect`) decisions.
4. **Zero-Friction Public Entry:** Core diagnostic tools (`/search` and all 7 `/tools/*` workflows) deliver immediate value on public playlists with no sign-in, credit card, or browser extension.
5. **Reversible Data Ownership:** Users can export filtered playlists to RFC-4180 CSV or Markdown at any time and wipe all stored library data plus revoke Google OAuth in one click.

## Accessibility & Inclusion

- **Contrast Standard:** WCAG 2.1 AA contrast compliance across all dark surfaces (`>= 4.5:1` for body and caption ink, `5.70:1` for primary CTA dark-ink-on-vermilion).
- **Keyboard-First Operability:** Skip-to-main-content link on every route targeting `#main-content`, global `:focus-visible` outlines, trapped modal keyboard focus with `Escape` close and focus restoration (`VideoModal`, `VideoPreviewModal`), and full keyboard triage (`K`, `L`, `R`, `Space`, `Z`, `ArrowLeft`/`ArrowRight`).
- **Touch Accessibility:** `>= 44px` minimum height on all mobile/touch interactive controls (`button`, `a`, `input`, `select`, `summary`).
- **Motion Sensitivity:** Full `prefers-reduced-motion: reduce` support disabling ambient WebGL2 shaders, 3D tilt, and smooth-scroll motion while preserving all content and interactive previews.
