---
name: VidList Pro
description: Broadcast Editing Suite dark design system for searching, triaging, and safely curating large YouTube playlists.
colors:
  suite-canvas: "#111214"
  suite-sidebar: "#16181D"
  suite-surface: "#191B1F"
  suite-elevated: "#1D2027"
  suite-raised: "#232730"
  suite-subtle: "#22262E"
  suite-hairline: "#2A2E37"
  suite-strong: "#3A404D"
  ink-primary: "#F5F7FA"
  ink-secondary: "#9AA3B2"
  ink-muted: "#7A8496"
  signal-vermilion: "#FF4F1F"
  signal-vermilion-hover: "#E64519"
  signal-vermilion-tint: "#2B1611"
  triage-keep: "#22C55E"
  triage-keep-tint: "#0F291E"
  triage-later: "#38BDF8"
  triage-later-tint: "#0E2433"
  triage-remove: "#F43F5E"
  triage-remove-tint: "#2E131A"
  triage-warn: "#F59E0B"
  triage-warn-tint: "#2B200E"
typography:
  display-hero:
    fontFamily: '"Bricolage Grotesque", "Public Sans", ui-sans-serif, system-ui, sans-serif'
    fontSize: "3.5rem"
    fontWeight: 700
    lineHeight: 1.05
    letterSpacing: "-0.03em"
  display-page:
    fontFamily: '"Bricolage Grotesque", "Public Sans", ui-sans-serif, system-ui, sans-serif'
    fontSize: "2.25rem"
    fontWeight: 700
    lineHeight: 1.15
    letterSpacing: "-0.025em"
  headline:
    fontFamily: '"Bricolage Grotesque", "Public Sans", ui-sans-serif, system-ui, sans-serif'
    fontSize: "1.5rem"
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: "-0.02em"
  title:
    fontFamily: '"Bricolage Grotesque", "Public Sans", ui-sans-serif, system-ui, sans-serif'
    fontSize: "1.125rem"
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: "-0.015em"
  body:
    fontFamily: '"Public Sans", ui-sans-serif, system-ui, -apple-system, sans-serif'
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.6
    letterSpacing: "0em"
  body-editorial:
    fontFamily: '"Public Sans", ui-sans-serif, system-ui, -apple-system, sans-serif'
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.75
    letterSpacing: "0em"
  label-mono:
    fontFamily: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace'
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: 1.4
    letterSpacing: "0.08em"
  telemetry-mono:
    fontFamily: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace'
    fontSize: "0.75rem"
    fontWeight: 600
    lineHeight: 1.3
    letterSpacing: "0em"
    fontFeature: '"tnum"'
rounded:
  sm: "4px"
  md: "6px"
  lg: "8px"
  xl: "12px"
  full: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "32px"
  2xl: "48px"
  3xl: "80px"
  touch-floor: "44px"
  cta-hero: "48px"
components:
  button-primary:
    backgroundColor: "{colors.signal-vermilion}"
    textColor: "{colors.suite-canvas}"
    rounded: "{rounded.lg}"
    padding: "10px 20px"
    height: "44px"
  button-primary-hover:
    backgroundColor: "{colors.signal-vermilion-hover}"
    textColor: "{colors.suite-canvas}"
  button-secondary:
    backgroundColor: "{colors.suite-surface}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.lg}"
    padding: "10px 20px"
    height: "44px"
  button-danger:
    backgroundColor: "{colors.triage-remove-tint}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.lg}"
    padding: "10px 20px"
    height: "44px"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.ink-secondary}"
    rounded: "{rounded.lg}"
    padding: "10px 20px"
    height: "44px"
  input-default:
    backgroundColor: "{colors.suite-sidebar}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.lg}"
    padding: "10px 16px"
    height: "44px"
  card-panel:
    backgroundColor: "{colors.suite-surface}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.xl}"
    padding: "24px"
  nav-item:
    backgroundColor: "transparent"
    textColor: "{colors.ink-secondary}"
    rounded: "{rounded.md}"
    padding: "0px 12px"
    height: "44px"
  nav-item-active:
    backgroundColor: "{colors.suite-surface}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.md}"
    padding: "0px 12px"
    height: "44px"
  triage-keep:
    backgroundColor: "{colors.triage-keep-tint}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.lg}"
    padding: "12px 16px"
    height: "48px"
  triage-later:
    backgroundColor: "{colors.triage-later-tint}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.lg}"
    padding: "12px 16px"
    height: "48px"
  triage-remove:
    backgroundColor: "{colors.triage-remove-tint}"
    textColor: "{colors.ink-primary}"
    rounded: "{rounded.lg}"
    padding: "12px 16px"
    height: "48px"
---

# Design System: VidList Pro

## Overview

**Creative North Star: "Broadcast Editing Suite"** (Direction A)

VidList Pro treats YouTube playlist curation like a dark-room broadcast grading suite—similar in restraint to a Sony PVM reference monitor sitting beside a tactile editing deck. Surfaces stay deliberately quiet in cool dark slate so 16:9 video thumbnails, quoted metadata evidence, and numeric telemetry carry the visual weight. One disciplined Signal Vermilion accent marks primary actions, playheads, focus rings, and active route dots, while four semantic triage hues communicate curation decisions strictly where a decision or diagnostic status exists.

The system adapts across three surface modes without changing palette or structural grammar:

- **Persuade (`/`)**: Editorial hero with interactive Focus Triage broadcast monitor, low-power WebGL2 studio backdrop, sequential 3-step pipeline strip, free-tool showcase, asymmetric feature bento, and a single split Early Access waitlist bay.
- **Operate (`/search`, `/tools`, `/tools/[slug]`, `/library`)**: Utility-first workbenches prioritizing immediate playlist input, tabular telemetry strips, keyboard-driven Focus Triage (`K` / `L` / `R` / `Space` / `Z`), filter/sort pills, and verified copy-plan previews.
- **Read (`/guides`, `/guides/[slug]`)**: Focused dark-room reading layouts with 16:9 cover cards, generous editorial line height (`15px / 28px`), sanitized tables and callouts, and contextual free-tool bridges.

VidList Pro explicitly rejects neo-brutalist thick black borders, offset drop shadows, decorative rainbow gradients, colored left side-stripes (`border-l-4`), stacked bordered cards inside bordered cards, and repetitive uppercase eyebrow/kicker tags above every section headline.

**Key Characteristics:**
- Dark-first (`color-scheme: dark`) five-step dark-slate surface ramp (`#111214` to `#232730`) with `1px` hairline structural framing.
- Single restrained Signal Vermilion (`#FF4F1F`) accent capped at `<= 10%` of viewport area, always paired with dark canvas ink (`#111214`) on solid buttons for `5.70:1` WCAG AA contrast.
- Three-font typographic triad: `Bricolage Grotesque` for editorial display, `Public Sans` for UI and long-form reading, and `JetBrains Mono` with `tabular-nums` for durations, indices, quotas, and keycaps.
- Strict accessibility baseline: `>= 44px` mobile touch targets, `2px` Signal Vermilion `:focus-visible` outlines, trapped modal focus, and a full `prefers-reduced-motion` collapse contract.

## Colors

A quiet, cool-neutral dark-slate suite (`hue ~264°`) anchored by one high-energy vermilion signal accent and four strictly semantic triage colors.

### Primary
- **Signal Vermilion** (`#FF4F1F` / `oklch(0.654 0.214 34.5)`): Primary CTAs, active sprint progress pips, playhead scrubber bars, active navigation/playlist status dots, text caret (`caret-color`), and global `:focus-visible` outlines. Always paired with dark canvas ink (`#111214`) on solid fills (`5.70:1`).
- **Signal Vermilion Hover** (`#E64519`): Hover fill for primary CTAs (`4.67:1` with `#111214` ink).
- **Signal Vermilion Tint** (`#2B1611`): Subtle selected-state fill for active hero preview index buttons and active running-copy status badges.
- **Inline Link Vermilion** (`#FF784F`, `#FF7A56`): High-contrast text-only vermilion tint used for inline editorial links, callout actions, and badge text on `#111214` (`7.19:1`) or `#191B1F` (`6.61:1`) surfaces where raw `#FF4F1F` text would feel visually harsh at small sizes.

### Semantic Triage
Used strictly for curation decisions, availability diagnostics, and operation status—never as decorative flair.
- **Keep / Protect Emerald** (`#22C55E` signal, `#0F291E` tint): Protected playlist memberships, healthy zero-issue counters, read-only status dots, and confirmation toasts. Text on tint uses `#86EFAC` (`11.03:1`), `#4ADE80` (`8.89:1`), or `#F5F7FA`.
- **Review Later Sky** (`#38BDF8` signal, `#0E2433` tint): Deferred review decisions, verified-copy tags, and verification-phase badges. Text on tint uses `#7DD3FC` (`9.55:1`) or `#F5F7FA`.
- **Removal Candidate Rose** (`#F43F5E` signal, `#2E131A` tint): Removal candidates, unavailable/deleted video flags, destructive disconnect actions, and error alerts. Text on tint uses `#FDA4AF` (`9.07:1`) or `#F5F7FA`.
- **Warning / Attention Amber** (`#F59E0B` signal, `#2B200E` tint): Duplicate video counts, possibly-outdated AI flags, rate-limit notices, paused jobs, and unprotect confirmations. Text on tint uses `#FCD34D` (`11.07:1`), `#FBBF24` (`9.56:1`), or `#F5F7FA`.

### Neutral
- **Suite Canvas** (`#111214` / `oklch(0.18 0.005 264)`): Primary viewport canvas, recessed inputs inside cards, and dark text ink on Signal Vermilion buttons.
- **Media Stage Obsidian** (`#0B0C0E`): Deep black-slate backing strictly behind 16:9 embedded video players and Hero PVM readability scrims (`FocusTriageDeck`, `VideoPreviewModal`, `HeroPvmMonitor`).
- **Suite Sidebar** (`#16181D` / `oklch(0.207 0.01 264)`): Collapsible `/library` playlist rail, flush card footer/dock bands, editorial blockquotes, table headers, and form bays.
- **Suite Surface** (`#191B1F` / `oklch(0.222 0.008 264)`): Primary cards, tool workbenches, triage cards, guide cards, and modal shells.
- **Suite Elevated** (`#1D2027` / `oklch(0.244 0.012 264)`): Interactive secondary buttons, active sidebar rows, keycap chips, and card hover lifts.
- **Suite Raised** (`#232730` / `oklch(0.273 0.014 264)`): Hover state for elevated controls and active queue selector pills.
- **Hairlines** (`#22262E` subtle, `#2A2E37` default, `#3A404D` strong): `1px` borders separating internal bands, card outlines, and hovered/modal shells.
- **Ink Ramp**: Primary `#F5F7FA` (`17.46:1` on canvas, `16.07:1` on surface), Editorial Body `#D6DCE6` / `#D1D7E2` / `#B4BCCB` (`13.60:1` on canvas for sustained long-form reading), Secondary `#9AA3B2` (`7.37:1` on canvas, `6.78:1` on surface), and Muted `#7A8496` (`4.97:1` on canvas, `4.71:1` on sidebar; step up to `#9AA3B2` on `#1D2027`+ surfaces).

### Complete Color & Semantic Token Reference

| Token / Slug | Hex | OKLCH | CSS Variable (`styles/globals.css`) | Tailwind Token (`tailwind.config.js`) | Role & Contrast Guarantee |
|---|---|---|---|---|---|
| `suite-canvas` | `#111214` | `oklch(0.18 0.005 264)`* | `--bg-canvas`, `--bg-canvas-oklch` | `suite-canvas` | Primary page canvas; button ink on `#FF4F1F` (`5.70:1` AA) |
| `suite-sidebar` | `#16181D` | `oklch(0.207 0.01 264)`* | `--bg-sidebar`, `--bg-sidebar-oklch` | `suite-sidebar` | Left playlist rail, flush dock bands, form bays, code/quotes |
| `suite-surface` | `#191B1F` | `oklch(0.222 0.008 264)`* | `--bg-surface`, `--bg-surface-oklch` | `suite-surface` | Primary cards, panels, tool widgets, modals |
| `suite-elevated` | `#1D2027` | `oklch(0.244 0.012 264)`* | `--bg-elevated`, `--bg-elevated-oklch` | `suite-elevated` | Interactive controls, secondary buttons, active sidebar row |
| `suite-raised` | `#232730` | `oklch(0.273 0.014 264)`* | `--bg-raised`, `--bg-raised-oklch` | `suite-raised` | Hover fill for elevated controls and active queue chips |
| `suite-subtle` | `#22262E` | `oklch(0.268 0.016 264.3)` | `--border-subtle` | `suite-subtle` | Internal `1px` dividers, table row hairlines, progress tracks |
| `suite-hairline` | `#2A2E37` | `oklch(0.301 0.017 266.4)` | `--border-default` | `suite-hairline` | Default `1px` card frames, inputs, buttons, panel outlines |
| `suite-strong` | `#3A404D` | `oklch(0.371 0.024 265.7)` | `--border-strong` | `suite-strong` | Hovered borders, modal shells, emphasized dividers |
| `ink-primary` | `#F5F7FA` | `oklch(0.975 0.005 258.3)` | `--ink-primary` | `ink-primary` | Headlines, video titles, primary labels (`17.46:1` on canvas) |
| `ink-secondary` | `#9AA3B2` | `oklch(0.713 0.024 260.7)` | `--ink-secondary` | `ink-secondary` | Descriptions, uploaders, secondary metadata (`7.37:1` on canvas) |
| `ink-muted` | `#7A8496` | `oklch(0.611 0.030 262.3)` | `--ink-muted` | `ink-muted` | Quiet metadata/placeholders on canvas/sidebar (`>= 4.71:1` AA) |
| `signal-vermilion` | `#FF4F1F` | `oklch(0.654 0.214 34.5)`* | `--accent-primary`, `--accent-primary-oklch` | `signal` | Primary CTAs, active playheads, focus rings (`5.70:1` w/ `#111214`) |
| `signal-vermilion-hover` | `#E64519` | `oklch(0.619 0.204 34.9)` | `--accent-hover` | `signal-hover` | Primary CTA hover fill (`4.67:1` w/ `#111214`) |
| `signal-vermilion-tint` | `#2B1611` | `oklch(0.228 0.036 34.2)` | `--accent-tint` | `signal-tint` | Selected vermilion tint fill for active preview/running pills |
| `triage-keep` | `#22C55E` | `oklch(0.723 0.192 149.6)` | `--triage-keep` | `triage-keep` | Keep / Protect signal border, indicator dot, zero-issue metric |
| `triage-keep-tint` | `#0F291E` | `oklch(0.256 0.039 163.8)` | `--triage-keep-tint` | `triage-keep-tint` | Keep surface tint (`#86EFAC` `11.03:1`, `#4ADE80` `8.89:1`) |
| `triage-later` | `#38BDF8` | `oklch(0.754 0.139 232.7)` | `--triage-later` | `triage-later` | Review Later signal border and verification status accent |
| `triage-later-tint` | `#0E2433` | `oklch(0.250 0.040 240.7)` | `--triage-later-tint` | `triage-later-tint` | Later surface tint (`#7DD3FC` `9.55:1`) |
| `triage-remove` | `#F43F5E` | `oklch(0.645 0.215 16.4)` | `--triage-remove` | `triage-remove` | Removal candidate, unavailable count, error border |
| `triage-remove-tint` | `#2E131A` | `oklch(0.230 0.045 4.8)` | `--triage-remove-tint` | `triage-remove-tint` | Removal/error surface tint (`#FDA4AF` `9.07:1`) |
| `triage-warn` | `#F59E0B` | `oklch(0.769 0.165 70.1)` | `--status-warning` | `triage-warn` | Duplicate/warning/attention signal border and metric |
| `triage-warn-tint` | `#2B200E` | `oklch(0.252 0.034 78.5)` | `--status-warning-tint` | `triage-warn-tint` | Warning surface tint (`#FCD34D` `11.07:1`, `#FBBF24` `9.56:1`) |

*\*Indicates exact `--*-oklch` CSS custom properties declared directly on `:root` in `styles/globals.css`; all other OKLCH entries are exact sRGB-to-OKLCH conversions of the canonical hex tokens.*

### Named Rules
**The 10% Signal Budget Rule.** Reserve Signal Vermilion (`#FF4F1F`) for at most 10% of any viewport: primary actions, active playheads, focus rings, and `6px–8px` status dots. Every secondary panel, border, and surface stays neutral dark slate.

**The Dark-Ink-on-Vermilion Rule.** Never place white text (`#FFFFFF` / `#F5F7FA`) on solid Signal Vermilion (`#FF4F1F` or `#E64519`) buttons. Always pair solid vermilion fills with Suite Canvas ink (`#111214`) to guarantee WCAG AA contrast (`5.70:1` default, `4.67:1` hover).

**The Triage-Only Semantic Rule.** Emerald, Sky, Rose, and Amber appear exclusively for curation decisions (`Keep`, `Later`, `Remove`), playlist health metrics (duplicates, unavailable rows), or job/alert statuses—never as decorative card accents.

## Typography

**Display Font:** `Bricolage Grotesque` (weights 500, 600, 700; fallback `"Public Sans", ui-sans-serif, system-ui, sans-serif`; utility `font-display`) brings editorial warmth and confident geometric headlines that keep a utility tool from feeling sterile.

**Body Font:** `Public Sans` (weights 400, 500, 600, 700; fallback `ui-sans-serif, system-ui, -apple-system, sans-serif`; utility `font-sans`) provides crisp, neutral UI legibility across dense tables, forms, and long-form guides.

**Mono / Telemetry Font:** `JetBrains Mono` (weights 400, 500, 600, 700; fallback `ui-monospace, SFMono-Regular, Menlo, monospace`; utility `font-mono`) anchors technical precision for durations, `#position` indices, keyboard shortcut caps (`K`, `L`, `R`, `Space`, `Z`), sprint counters, quota estimates, and tool badges.

All `h1`, `h2`, and `h3` elements apply `text-wrap: balance` globally in `styles/globals.css`.

### Hierarchy

| Role | Family | Weight | Size (Mobile → Desktop) | Line Height | Tracking / Measure | Usage |
|---|---|---|---|---|---|---|
| **Display Hero** | `Bricolage Grotesque` | 700 | `36px → 56px` (`text-4xl sm:text-5xl lg:text-[3.5rem]`) | `1.05` | `-0.03em` floor | Landing hero `h1` (`components/Hero.js`) |
| **Display Page** | `Bricolage Grotesque` | 700 | `30px → 48px` (`text-3xl sm:text-5xl` or `sm:text-4xl`) | `1.1–1.15` | `-0.025em` to `tracking-tight` | `/search`, `/tools`, `/guides`, `/library` page `h1` & section `h2` |
| **Headline** | `Bricolage Grotesque` | 700 | `20px → 24px` (`text-xl sm:text-2xl`) | `1.25–1.35` | `-0.02em` | Feature bento cards, Focus Triage video title, VideoModal `h2` |
| **Title** | `Bricolage Grotesque` / `Public Sans` | 600–700 | `16px → 18px` (`text-base` to `text-lg`) | `1.35` | `-0.015em` | Guide card titles, tool card titles, VideoGrid item titles |
| **Body** | `Public Sans` | 400–500 | `14px → 16px` (`text-sm` to `text-base`) | `1.6` (`leading-relaxed`) | `0em`; `max-w-[46ch]` hero lead, `max-w-2xl` intros | Descriptions, card copy, form hints, workspace notices |
| **Editorial Body** | `Public Sans` | 400 | `15px` (`text-[15px]`) | `1.87` (`leading-7`, `28px`) | `max-w-4xl` container (`#D6DCE6` ink) | Sanitized long-form guides (`app/guides/[slug]/page.tsx`) |
| **Label Mono** | `JetBrains Mono` | 500 | `10px → 12px` (`text-[10px]` to `text-xs`) | `1.4` | `0.06em` to `0.14em` uppercase | Tool badges (`TOOL 01 // DURATION`), `GUIDE`/`PLAYBOOK` tags, table headers |
| **Telemetry Mono** | `JetBrains Mono` | 500–600 | `11px → 24px` (`text-[11px]` to `text-2xl`) | `1.2–1.4` | `tabular-nums` mandatory | Video durations (`14:20`), `#14`, `Sprint 4 / 10`, stat tiles, keycaps |

### Named Rules
**The Tracking Floor Rule.** Never tighten display tracking past `-0.03em`. Negative tracking applies only to `Bricolage Grotesque` headings (`-0.015em` to `-0.03em`); body copy stays at neutral `0em`.

**The Tabular Telemetry Rule.** Every changing numeric readout—durations, playlist item counts, sprint progress (`4 / 10`), position indices (`#14`), and quota estimates—uses `font-mono` paired with `tabular-nums` so columns and scrubbers never jitter.

**The Zero-Eyebrow Discipline.** Do not stack decorative uppercase eyebrow kickers above section headlines (`Hero`, `FeatureGrid`, `PricingCard`, `/guides`, `/tools`). Lead directly with the heading; use monospace metadata badges only for genuine structural labels (card footer tags, tool indices, or inline status pills).

## Layout

VidList Pro uses Tailwind's standard responsive breakpoints (`sm: 640px`, `md: 768px`, `lg: 1024px`) with surface-specific container widths and predictable horizontal gutters (`px-4 sm:px-6 lg:px-8`).

- **Standard Public Container (`max-w-6xl`, `1152px`)**: Used on `/`, `/search`, `/tools`, `/guides`, and default `SiteHeader` (`maxWidth="default"`).
- **Focused Tool Container (`max-w-5xl`, `1024px`)**: Used on `/tools/[slug]` so above-the-fold `ToolWidget` telemetry and comparison tables stay tightly grouped.
- **Editorial Reader Container (`max-w-4xl`, `896px`)**: Used on `/guides/[slug]` to maintain comfortable dark-mode reading measure across paragraphs, blockquotes, and horizontally scrollable tables.
- **Wide Operate Workspace (`max-w-[1440px]`)**: Used on `/library` (`SiteHeader maxWidth="wide"`) with a collapsible `264px` sticky left playlist rail (`lg:grid-cols-[264px_minmax(0,1fr)] gap-6`) and an asymmetric Focus Triage split (`lg:grid-cols-[minmax(0,1.18fr)_minmax(0,1fr)]`).
- **Editorial Marketing Grids**: Landing hero uses a `12-column` split (`lg:col-span-6` / `lg:col-span-6`); `FeatureGrid` uses an alternating `7/5` and `5/7` asymmetric bento (`gap-5`); `TestimonialCard` uses a `3-column` hairline-divided pipeline strip (`divide-y md:divide-y-0 md:divide-x`) above a `4-column` free-tool row.
- **Vertical Section Rhythm**: Marketing sections use `py-14 sm:py-20 lg:py-24` (hero) and `py-20 sm:py-24` (features, waitlist) separated by full-bleed `1px` `#2A2E37` section hairlines. Operate pages use tighter `py-5 sm:py-6` (`/library`) or `py-8 sm:py-12` (`/tools/[slug]`, `/search`).
- **Touch Target Floor**: Every interactive control (`a`, `button`, `input`, `select`, `summary`) meets a `>= 44px` minimum height on mobile/touch viewports (`min-h-[44px]`). Hero primary CTAs and Focus Triage decision buttons step up to `min-h-[48px]`. Compact desktop density (`sm:min-h-[36px]`, `sm:min-h-[34px]`, `sm:min-h-[38px]`) is permitted only above the `sm` (`640px`) breakpoint in dense `/library` toolbars.

## Elevation & Depth

VidList Pro uses a **flat tonal-layering + `1px` hairline model**—depth comes from stepping up the dark-slate luminance ladder (`#0B0C0E` → `#111214` → `#16181D` → `#191B1F` → `#1D2027` → `#232730`) framed by crisp `1px` borders, not from drop shadows.

### Shadow Vocabulary
- **Default Surfaces & Cards**: `box-shadow: none`. No offset neo-brutalist shadows and no ghost-card blur halos.
- **Modal Dialog Scrim (`VideoModal`)**: `backdrop-blur-sm` over `#111214/85` (or `bg-black/80 backdrop-blur-[2px]` in `VideoPreviewModal`) with `shadow-2xl` reserved exclusively for the floating `VideoModal` shell to separate it from dense search grids underneath.
- **Sticky Header Backdrop (`SiteHeader`)**: `bg-suite-canvas/95 backdrop-blur-md border-b border-suite-hairline` so scrolling content glides cleanly behind the navigation bar.

### Semantic Z-Index Scale
Declared on `:root` in `styles/globals.css`:
- `--z-dropdown: 20` — Menus and popovers
- `--z-sticky: 30` — Sticky toolbars and sidebar rails (`SiteHeader` uses `z-50` above workspace rails; skip-link elevates to `z-[60]`)
- `--z-modal-backdrop: 40` — Modal scrims
- `--z-modal: 50` — `VideoModal` and `VideoPreviewModal` dialogs
- `--z-toast: 60` — Skip-to-content link and transient status notifications

### Motion & WebGL2 Hero Shader Budget
- **UI State Transitions**: State-conveying `transition-colors` and `transition-opacity` at `150ms` (`duration-150`). Cover image hover scale is restrained to `scale-[1.02]`–`scale-[1.03]` at `300ms ease-out`. Never use `transition-all`.
- **Reduced-Motion Contract (`styles/globals.css`)**: Under `@media (prefers-reduced-motion: reduce)`, `scroll-behavior` forces `auto`, CSS animation durations collapse to `1ms` (`animation-iteration-count: 1`), and transitions restrict to `color, background-color, border-color, opacity` at `80ms`. Both WebGL2 hero canvases and the desktop 3D card tilt immediately bail out on `prefers-reduced-motion: reduce` and fall back cleanly to a static radial CSS gradient and SSR `<img>` frames.
- **WebGL2 Hero Shader Budget (`HeroBroadcastBackdrop.js`, `HeroPvmMonitor.js`)**:
  - Low-power context flags: `{ alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' }`, falling back from `webgl2` to `webgl` to CSS/SSR.
  - Pixel density caps: `Math.min(devicePixelRatio, 1.5)` for the ambient backdrop and `Math.min(devicePixelRatio, 2)` for the 16:9 PVM monitor.
  - Lifecycle throttling: `IntersectionObserver` (`threshold: 0.01`) stops the `requestAnimationFrame` loop when scrolled out of view; `document.visibilitychange` pauses when the tab is hidden; `HeroPvmMonitor` sleeps completely at rest and wakes on demand only during `380ms` wipe transitions, `K/L/R` triage flashes, or active fine-pointer hover.
  - Failure safety: `webglcontextlost` cleanly cancels animation frames and fades back to the underlying CSS backdrop and static thumbnail `<img>`. Desktop 3D deck tilt (`Hero.js`) activates strictly when `(pointer: fine)` matches.

### Named Rules
**The 1px Hairline Depth Rule.** All structural borders are `1px` (`#22262E` internal, `#2A2E37` frame, `#3A404D` hover/modal). Never introduce `2px` or `3px` structural borders or offset drop shadows.

**The No Nested Box Walls Rule.** Separate sub-sections inside a card using a `1px` `#22262E` divider and a flush recessed `#16181D` band rather than placing bordered cards inside bordered cards (`FeatureGrid`, `PricingCard`, `FocusTriageDeck`).

**The No Side-Stripe Accent Rule.** Never use `border-l-4` or `border-l-2` colored bars on cards, sidebar rows, or alerts. Indicate active state through an elevated `#1D2027` surface fill plus a `6px–8px` Signal Vermilion dot (`rounded-full`) or border lift.

## Shapes

Controlled, utilitarian rounding that reads like broadcast hardware panels—never sharp brutalist rectangles and never soft consumer bubbles.

- **Micro (`4px` / `rounded`)**: `BrandMark` housing, inline search `<mark>` highlights, inline `<code>` tags, compact duration/status overlays on thumbnails.
- **Small (`6px` / `rounded-md`)**: Navigation links, badges, keyboard keycaps (`K`, `L`, `R`, `Space`, `Z`), compact tool inputs and secondary pills.
- **Medium (`8px` / `rounded-lg`)**: Primary and secondary buttons, text inputs, `<select>` dropdowns, alert callouts, embedded `16:9` media viewports, tool directory cards.
- **Large (`12px` / `rounded-xl`)**: Primary workspace cards, feature bento cards, hero Focus Triage deck, guide cards, waitlist split panel, and modal shells (`16px` hard ceiling across the entire system).
- **Full (`9999px` / `rounded-full`)**: Status indicator dots (`6px`/`8px`), Focus Triage 10-pip sprint indicators, play button circle (`56px`), `<progress>` tracks, and custom dark scrollbars.
- **Media Aspect Framing**: Every video preview, hero PVM monitor, Focus Triage stage, guide card cover, and inline editorial guide image locks to `16:9` (`aspect-video`) with `object-cover` and a `1px` frame border.

## Components

### SiteHeader & BrandMark (`components/SiteHeader.tsx`)
Sticky top broadcast bar shared across Pages Router and App Router.
- **Anatomy**: `min-h-[68px]`, sticky `top-0 z-50`, `bg-[#111214]/95 backdrop-blur-md`, `1px` bottom `#2A2E37` hairline. Supports `maxWidth="default"` (`max-w-6xl`) and `maxWidth="wide"` (`max-w-[1440px]` on `/library`).
- **Skip Link**: First focusable child (`href="#main-content"`), visually hidden (`sr-only`) until focused (`focus:not-sr-only`), rendering a `44px`-tall Signal Vermilion (`#FF4F1F`) pill with `#111214` ink and `2px` `#F5F7FA` outer ring at `z-[60]`. Every page `<main>` exposes `id="main-content"`.
- **BrandMark**: `20px` (`sm`) or `24px` (`md`) `4px`-rounded square (`bg-[#FF4F1F]/15 border-[#FF4F1F]/40`) housing a Signal Vermilion play triangle SVG, paired with `Bricolage Grotesque` bold wordmark.
- **Navigation & Mobile Wrap**: Four primary destinations (`Free Search`, `Tools`, `Guides`, `Library` with `Beta` mono tag). Active route gets `aria-current="page"`, `#191B1F` surface fill, `#2A2E37` border, and a `6px` Signal Vermilion dot. Below `md` (`768px`), `<nav>` wraps to row 2 (`order-3 md:order-2`) separated by a `1px` `#22262E` hairline while the brand link and `Join Waitlist` CTA remain on row 1.

### Buttons (`components/Button.js`, `app/library/library-utils.ts`)
Tactile, flat controls with `150ms` color transitions and `>= 44px` mobile height (`sm:min-h-[36px]` permitted in `/library` toolbars).
- **Primary**: `#FF4F1F` fill, `#111214` semibold text, `8px` radius, hover `#E64519`.
- **Secondary**: `#191B1F` (marketing) or `#1D2027` (`/library`) fill, `#F5F7FA` text, `1px` `#2A2E37` border, hover `#22262E`/`#232730` + `#3A404D` border.
- **Danger**: `#2E131A` fill, `#FDA4AF` text, `1px` `#F43F5E/50` border, hover `#3F1923` + `#F43F5E` border.
- **Ghost**: Transparent fill, `#9AA3B2` text, hover `#22262E` fill + `#F5F7FA` text.
- **States**: `:focus-visible` `2px` Signal Vermilion ring with `2px` offset; `:disabled` `opacity-40`/`opacity-50` with `cursor-not-allowed`.

### Inputs & Selects (`components/Input.js`, `components/PricingCard.js`, `app/library/library-utils.ts`)
Recessed form controls designed for rapid URL pasting and keyboard filtering.
- **Shape & Surface**: `8px` radius (`6px` in `ToolWidget`), `min-h-[44px]` (`sm:min-h-[38px]` in `/library`), `#16181D` or `#111214` recessed fill, `1px` `#2A2E37` border, `#F5F7FA` text, `#7A8496`/`#9AA3B2` placeholder, Signal Vermilion text caret.
- **States**: Hover lifts border to `#3A404D`; focus applies `#FF4F1F` border + `2px` Signal Vermilion ring; error exposes `aria-invalid="true"` + `aria-describedby` linked to a `role="alert"` Rose or Amber callout.

### Focus Triage Deck (`app/library/focus-triage-deck.tsx`, preview in `components/Hero.js`)
Signature keyboard-first curation instrument for processing large playlists in 10-video sprints.
- **Queue Strip & Sprint Bar**: Top queue filter chips (`Needs attention`, `Likely keeps`, `Removal proposals`, `Unreviewed`) with `6px` Signal Vermilion active dot and mono item counts. Directly below sits a 10-pip `role="progressbar"` (`SPRINT_GOAL = 10`) filling left-to-right in Signal Vermilion alongside `Card X of Y` tabular telemetry and desktop keycap hints.
- **Asymmetric Card Stage**: `12px`-rounded `#191B1F` card split into a `#0B0C0E` left `16:9` media stage (thumbnail, `#position`, availability/duplicate badges, duration pill, `56px` inline play button switching to `youtube-nocookie.com` embed) and a right context column (saved decision badge, `Bricolage Grotesque` title, uploader, collapsible quoted AI metadata evidence box, expandable description).
- **K / L / R Action Dock**: Flush `#16181D` footer separated by a `1px` `#22262E` hairline containing three `48px`-tall semantic buttons: **Keep / protect (`K`)** in Emerald (`#0F291E` / `#4ADE80`), **Review later (`L`)** in Sky (`#0E2433` / `#7DD3FC`), and **Removal candidate (`R`)** in Rose (`#2E131A` / `#FDA4AF`). Additional shortcuts: `Space` toggles inline playback, `Z` triggers the Emerald undo toast, and `ArrowLeft`/`ArrowRight` step without saving.
- **Protection Guard**: Items marked `Keep / protect` lock the K/L/R dock and display an explicit two-step `Unprotect entry` → `Confirm unprotect` amber confirmation flow so protected entries cannot be accidentally overwritten.

### Tool Widget (`app/tools/tool-widget.tsx`)
Interactive read-only playlist workbench powering all seven `/tools/[slug]` utilities.
- **Anatomy**: `8px`-rounded `#191B1F` panel with mono tool badge (`TOOL 01 // DURATION`), live `READ-ONLY · NO SIGN-IN` badge with Emerald dot, single-row URL/ID form with abortable `Cancel` control during pagination, and `role="status"` progress text.
- **Telemetry & Actions**: 4-tile mono stats grid (`Loaded Videos`, `Total Runtime`, `Duplicates`, `Unavailable`) on recessed `#16181D` tiles, mode-specific panels (1.25x–2x playback multipliers, duplicate position groups), filter/sort/keyword controls, bounded `Load up to 250` expansion, and client-side RFC-4180 CSV + Markdown checklist downloads.

### Guide Cards & Editorial Reader (`app/guides/page.tsx`, `app/guides/[slug]/page.tsx`)
Dark-room editorial publishing components backed by Supabase + Harbor SEO.
- **Guide Card**: `12px`-rounded `#191B1F` link card in a `2-column` desktop grid (`md:grid-cols-2 gap-6`), leading with a full-bleed `16:9` (`aspect-video`) cover image (or play-frame SVG fallback on `#16181D`), mono `GUIDE`/`PLAYBOOK` badge + UTC date + read-time estimate, `Bricolage Grotesque` `20px` title (hovering to Signal Vermilion), `line-clamp-2` summary, and `1px` hairline footer with `Read guide →`.
- **Editorial Reader**: `max-w-4xl` article container with breadcrumb nav (`44px` touch links), top relevant-tool callout band, sanitized HTML prose (`15px / leading-7` `#D6DCE6`, `1px`-bordered `#16181D` blockquotes and code blocks, `16:9` rounded-xl inline figures, horizontally scrollable tables with `#191B1F` mono headers), contextual 3-tool strip, and Early Access CTA.

### VideoModal & VideoPreviewModal (`components/VideoModal.js`, `app/library/video-preview-modal.tsx`)
Accessible dual-pane inspection dialogs with strict keyboard containment.
- **Accessibility Contract**: `role="dialog" aria-modal="true" aria-labelledby`, body scroll lock (`document.body.style.overflow = "hidden"`), initial focus on the `44×44px` Close button, `Escape` key dismissal, backdrop click dismissal, and focus restoration to the triggering element on unmount. `VideoModal` additionally implements a full `Tab` / `Shift+Tab` focus trap across all focusable children including the embedded `<iframe>`.
- **Layout**: `max-w-5xl h-[92vh]` (`VideoModal`) split `50/50` on `md+` between the `#111214` embedded player + metadata/description pane and the `#191B1F` live transcript search pane with clickable mono timestamp seek rows (`isActive` highlights in Signal Vermilion with `#111214` ink).

## Do's and Don'ts

### Do:
- **Do** use semantic Tailwind tokens (`suite-canvas`, `suite-surface`, `suite-hairline`, `ink-primary`, `ink-secondary`, `signal`, `triage-keep`, etc.) and CSS custom properties from `styles/globals.css` rather than introducing new ad-hoc grays or accents.
- **Do** pair solid Signal Vermilion (`#FF4F1F`, `#E64519`) backgrounds with Suite Canvas dark ink (`#111214`) to preserve `5.70:1` / `4.67:1` WCAG AA contrast.
- **Do** enforce `min-h-[44px]` on every mobile/touch interactive control (`button`, `a`, `input`, `select`, `summary`) and expose `id="main-content"` on every page `<main>` for the `SiteHeader` skip-link.
- **Do** apply `font-mono tabular-nums` to all durations, item counts, `#position` indices, sprint pips, and quota readouts.
- **Do** separate internal card bands with a `1px` `#22262E` hairline and flush `#16181D` surface rather than nesting bordered boxes.
- **Do** honor `prefers-reduced-motion: reduce` for any new animation, canvas, or hover transform, and preserve exact hex/RGB literals inside WebGL shader strings and SVG attributes.

### Don't:
- **Don't** put white ink (`#FFFFFF` or `#F5F7FA`) on solid `#FF4F1F` or `#E64519` buttons—it drops below WCAG AA contrast for normal text.
- **Don't** add eyebrows/kickers above section headlines, `border-l-4` colored side-stripes on cards/alerts, thick `2px`/`3px` black borders, or offset drop shadows.
- **Don't** use `transition-all`; explicitly scope transitions to `transition-colors`, `transition-opacity`, or `transition-transform` at `150ms`–`300ms`.
- **Don't** use Emerald, Sky, Rose, or Amber triage tokens as decorative gradients or marketing badges unrelated to curation state or playlist diagnostics.
- **Don't** let `#7A8496` (`ink-muted`) sit on elevated `#1D2027` or `#232730` surfaces; step up to `#9AA3B2` (`ink-secondary`) to maintain `>= 4.5:1` contrast.
- **Don't** mount WebGL or continuous `requestAnimationFrame` loops without `IntersectionObserver` pausing, `visibilitychange` pausing, DPR capping, and a non-WebGL SSR/reduced-motion fallback.
