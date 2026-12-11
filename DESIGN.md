# VidList Pro — Direction A ("Broadcast Editing Suite") Design System

Direction A treats playlist curation like a dark-room editing suite: quiet dark-slate surfaces, crisp 1px structural hairlines, high-legibility typography, and one disciplined Signal Vermilion accent reserved strictly for primary actions and active playhead indicators.

## 1. Color Tokens

### Neutral Surfaces (Dark-Slate Ramp)
| Token | Hex | Role |
|---|---|---|
| `--bg-canvas` | `#111214` | Primary page canvas |
| `--bg-sidebar` | `#16181D` | Left navigation rail, docked bars, table headers, recessed callouts |
| `--bg-surface` | `#191B1F` | Primary cards, workspace panels, modals |
| `--bg-elevated` | `#1D2027` | Interactive controls, secondary buttons, active sidebar rows |
| `--bg-raised` | `#232730` | Hover state for elevated controls and active filter chips |

### Hairline Borders (1px Only)
| Token | Hex | Role |
|---|---|---|
| `--border-subtle` | `#22262E` | Internal section dividers, table row hairlines |
| `--border-default` | `#2A2E37` | Card frames, inputs, buttons, panel outlines |
| `--border-strong` | `#3A404D` | Hovered borders, modal shells, emphasized dividers |

### Ink & Contrast
All body and caption ink meets WCAG AA (>= 4.5:1) against its backing surface.
| Token | Hex | Usage |
|---|---|---|
| `--ink-primary` | `#F5F7FA` | Headlines, video titles, primary button & control text (~17:1 on canvas) |
| `--ink-secondary` | `#9AA3B2` | Descriptions, channel names, secondary metadata (~7.5:1 on canvas) |
| `--ink-muted` | `#7A8496` | Quiet metadata on `#111214`/`#16181D` (>= 4.6:1); use `#8B95A7` or `#9AA3B2` on `#1D2027`+ |

### Signal Accent (Restrained <= 10%)
| Token | Hex | Usage |
|---|---|---|
| `--accent-primary` | `#FF4F1F` | Primary CTAs (paired with `#111214` dark ink for 5.70:1 AA contrast), active tab underlines, active sprint pips, active playlist dot, focus-visible rings |
| `--accent-hover` | `#E64519` | Primary CTA hover (4.67:1 with `#111214` ink) |
| `--accent-tint` | `#2B1611` | Subtle vermilion selected-state fill |

### Semantic Triage Tokens
Used strictly for curation decisions and status feedback — never as decoration.
| Role | Signal Hex | Surface Tint | Text on Tint |
|---|---|---|---|
| Keep / Protect (Emerald) | `#22C55E` | `#0F291E` | `#4ADE80` / `#F5F7FA` |
| Review Later (Sky) | `#38BDF8` | `#0E2433` | `#7DD3FC` / `#F5F7FA` |
| Removal Candidate (Rose) | `#F43F5E` | `#2E131A` | `#FDA4AF` / `#F5F7FA` |
| Warning / Attention (Amber) | `#F59E0B` | `#2B200E` | `#FBBF24` / `#F5F7FA` |

## 2. Typography

Loaded via Google Fonts `<link>` in `app/layout.tsx` and `pages/_document.js` so offline builds remain resilient.

- **Display (`font-display`)**: `Bricolage Grotesque` (500, 600, 700) — page headings, playlist titles, focus card titles. Keep `letter-spacing >= -0.03em` and apply `text-wrap: balance`.
- **UI Body (`font-sans`)**: `Public Sans` (400, 500, 600, 700) — navigation, labels, body copy, controls.
- **Mono (`font-mono`)**: `JetBrains Mono` (400, 500, 600, 700) — timestamps, video durations, `#position` indices, keyboard shortcut caps (`K`, `L`, `R`, `Space`, `Z`), quota & sprint counters. Always pair numeric counters with `tabular-nums`.

## 3. Geometry & Surface Rules

- **1px hairline borders everywhere**: No `2px`/`3px` black borders.
- **Zero offset drop shadows**: No neo-brutalist `shadow-neo` or ghost-card `1px border + wide blur shadow` combinations.
- **No side-stripe accents**: Never use `border-l-4` or `border-l-2` colored stripes on cards, list items, or alerts. Indicate active items with a subtle surface lift (`#1D2027`) plus a small Signal Vermilion status dot (`w-2 h-2 rounded-full bg-[#FF4F1F]`) or underline.
- **No nested box walls**: Separate sections inside a panel with 1px `#22262E` dividers or recessed `#16181D` bands rather than stacking bordered cards inside bordered cards.
- **Radius scale**: `rounded-md` (6px) for badges/keycaps, `rounded-lg` (8px) for buttons/inputs/callouts, `rounded-xl` (12px) for cards and modals (max 16px).

## 4. Interaction, Motion & Accessibility

- **Focus rings**: Every interactive control exposes a visible `2px solid #FF4F1F` `:focus-visible` outline with `2px` offset.
- **Touch targets**: Mobile interactive buttons meet `>= 44px` minimum height (`min-h-[44px] sm:min-h-[36px]`).
- **Motion**: State-conveying `transition-colors` / `transition-opacity` at `150ms` (`duration-150`). Never use `transition-all`.
- **Reduced motion**: `@media (prefers-reduced-motion: reduce)` in `styles/globals.css` collapses durations and smooth scrolling.
- **Semantic z-index scale**: `--z-dropdown: 20`, `--z-sticky: 30`, `--z-modal-backdrop: 40`, `--z-modal: 50`, `--z-toast: 60`.
