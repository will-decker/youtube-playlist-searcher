export type SeoToolMode =
  | "length"
  | "duplicates"
  | "unavailable"
  | "sort-duration"
  | "export-csv"
  | "search"
  | "compare";

export interface SeoToolHighlight {
  label: string;
  detail: string;
}

export interface SeoToolStep {
  step: string;
  title: string;
  body: string;
}

export interface SeoToolFaq {
  question: string;
  answer: string;
}

export interface SeoToolDefinition {
  slug: string;
  mode: SeoToolMode;
  badge: string;
  shortName: string;
  h1: string;
  subtitle: string;
  metaTitle: string;
  metaDescription: string;
  keywords: string[];
  widgetHeading: string;
  widgetHint: string;
  highlights: SeoToolHighlight[];
  workflowSteps: SeoToolStep[];
  faqs: SeoToolFaq[];
  waitlistPitch: {
    heading: string;
    body: string;
  };
  relatedSlugs: string[];
}

export function getSiteUrl(): string {
  const raw = process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://vidlistpro.com";
  return raw.replace(/\/+$/, "");
}

export const SEO_TOOLS: readonly SeoToolDefinition[] = [
  {
    slug: "youtube-playlist-length-calculator",
    mode: "length",
    badge: "TOOL 01 // DURATION",
    shortName: "Playlist Length Calculator",
    h1: "YouTube Playlist Length Calculator",
    subtitle:
      "Calculate the total watch time, average video length, and 1.25x to 2x playback times for any public YouTube playlist.",
    metaTitle: "YouTube Playlist Length Calculator (1.25x, 1.5x, 2x Speed) · VidList Pro",
    metaDescription:
      "Measure total YouTube playlist duration, average video length, and playback time at 1.25x, 1.5x, 1.75x, and 2x speed. Free, no sign-in required.",
    keywords: [
      "youtube playlist length calculator",
      "youtube playlist duration",
      "total time of youtube playlist",
      "playlist watch time calculator",
    ],
    widgetHeading: "Calculate playlist watch time",
    widgetHint:
      "Paste any public or unlisted YouTube playlist URL or playlist ID to compute total runtime and playback-speed targets.",
    highlights: [
      {
        label: "Speed-adjusted totals",
        detail: "See exact completion time at 1x, 1.25x, 1.5x, 1.75x, and 2x playback speed.",
      },
      {
        label: "Bounded multi-page scan",
        detail: "Inspect the first 50 items immediately and expand up to 250 items with one click.",
      },
      {
        label: "Average & range metrics",
        detail: "Spot marathon lectures alongside short clips before committing to a study queue.",
      },
    ],
    workflowSteps: [
      {
        step: "01",
        title: "Paste a playlist URL or ID",
        body: "Drop any public YouTube playlist link (such as youtube.com/playlist?list=...) or bare playlist ID into the calculator above.",
      },
      {
        step: "02",
        title: "Review total & speed-adjusted runtime",
        body: "Inspect total hours and minutes, average clip duration, and playback-speed projections to plan your study or editing schedule.",
      },
      {
        step: "03",
        title: "Trim bloat before watching",
        body: "Filter out duplicate or unavailable entries, or move to VidList Pro Library to visually triage large private playlists.",
      },
    ],
    faqs: [
      {
        question: "How does the YouTube playlist length calculator work?",
        answer:
          "It fetches the playlist's public items through the YouTube Data API, sums each available video's duration, and calculates average runtime plus 1.25x, 1.5x, 1.75x, and 2x completion estimates.",
      },
      {
        question: "Why are private playlists or Watch Later not supported here?",
        answer:
          "Unauthenticated public requests can only read public and unlisted playlists. Private playlists require your signed-in YouTube OAuth session in VidList Pro Library, and YouTube's official API blocks third-party access to Watch Later.",
      },
      {
        question: "How many videos can I measure in the free calculator?",
        answer:
          "The free tool loads 50 videos on the first request and lets you expand up to 250 videos in bounded steps. For 500+ video playlists, connect your account in VidList Pro Library for durable background snapshots.",
      },
      {
        question: "Do deleted or private videos skew the total length?",
        answer:
          "Unavailable entries have no runtime metadata, so they are excluded from the duration sum and flagged separately so you know how many missing items sit in the playlist.",
      },
    ],
    waitlistPitch: {
      heading: "Managing a 500-video course or private playlist?",
      body: "Connect read-only in VidList Pro Library to import full snapshots, visually triage what stays with keyboard shortcuts, and copy a clean list to a new private playlist.",
    },
    relatedSlugs: [
      "sort-youtube-playlist-by-duration",
      "find-duplicate-youtube-playlist-videos",
      "export-youtube-playlist-to-csv",
    ],
  },
  {
    slug: "find-duplicate-youtube-playlist-videos",
    mode: "duplicates",
    badge: "TOOL 02 // DEDUPLICATION",
    shortName: "Duplicate Video Finder",
    h1: "Find Duplicate Videos in a YouTube Playlist",
    subtitle:
      "Detect repeated video IDs across any public YouTube playlist, see every duplicate position, and export a clean audit list.",
    metaTitle: "Find Duplicate YouTube Playlist Videos Free · VidList Pro",
    metaDescription:
      "Scan any public YouTube playlist for duplicate videos by exact video ID, inspect every repeated position, and export duplicates to CSV.",
    keywords: [
      "find duplicate youtube playlist videos",
      "youtube playlist duplicate remover",
      "check youtube playlist for duplicates",
      "deduplicate youtube playlist",
    ],
    widgetHeading: "Scan a playlist for duplicates",
    widgetHint:
      "Paste a public playlist URL or ID. Every repeated video ID is grouped with its exact playlist positions.",
    highlights: [
      {
        label: "Exact video ID matching",
        detail: "Catches true duplicates even when you saved the same talk months apart.",
      },
      {
        label: "Position-level breakdown",
        detail: "Shows the exact # index of every occurrence so you never delete the wrong copy.",
      },
      {
        label: "Zero edits to your source",
        detail: "Read-only inspection keeps your original YouTube playlist untouched.",
      },
    ],
    workflowSteps: [
      {
        step: "01",
        title: "Load your playlist",
        body: "Paste a public playlist link and expand up to 250 items so duplicates separated by dozens of saves are caught together.",
      },
      {
        step: "02",
        title: "Switch to the Duplicates view",
        body: "The scanner highlights every video ID appearing more than once and labels its exact positions in the playlist.",
      },
      {
        step: "03",
        title: "Export or build a clean copy",
        body: "Download the duplicate report as CSV, or use VidList Pro Library to keep one copy and publish a verified deduplicated playlist.",
      },
    ],
    faqs: [
      {
        question: "How are duplicate videos detected?",
        answer:
          "Each playlist entry carries an underlying YouTube video ID. When the same video ID appears in two or more playlist positions, all occurrences are flagged as duplicates.",
      },
      {
        question: "Does this tool automatically delete duplicates from my YouTube playlist?",
        answer:
          "No. The free tool is strictly read-only and never modifies your playlists. In VidList Pro Library, cleanup uses reviewed copy-to-new-playlist plans so your original playlist stays intact.",
      },
      {
        question: "Can it find duplicates across more than 50 videos?",
        answer:
          "Yes. Use the Load up to 250 button to scan additional pages and detect duplicates across the full loaded window.",
      },
      {
        question: "What if two different channels re-uploaded the same clip?",
        answer:
          "Re-uploads have distinct YouTube video IDs, so exact ID deduplication won't merge them automatically. Use keyword search or AI review criteria in VidList Pro Library to spot overlapping topics.",
      },
    ],
    waitlistPitch: {
      heading: "Deduplicate private playlists without risking accidental deletes",
      body: "VidList Pro Library runs duplicate detection across your full snapshot before pagination and copies only your approved items into a new private playlist.",
    },
    relatedSlugs: [
      "find-deleted-youtube-playlist-videos",
      "youtube-playlist-length-calculator",
      "export-youtube-playlist-to-csv",
    ],
  },
  {
    slug: "find-deleted-youtube-playlist-videos",
    mode: "unavailable",
    badge: "TOOL 03 // DEAD LINKS",
    shortName: "Deleted & Unavailable Finder",
    h1: "Find Deleted & Unavailable YouTube Playlist Videos",
    subtitle:
      "Locate every Deleted video, Private video, and missing-metadata slot cluttering a YouTube playlist—with exact positions.",
    metaTitle: "Find Deleted & Private Videos in a YouTube Playlist · VidList Pro",
    metaDescription:
      "Identify deleted, private, and unavailable videos in any public YouTube playlist with exact positions and one-click CSV export.",
    keywords: [
      "find deleted youtube playlist videos",
      "find unavailable videos in youtube playlist",
      "youtube playlist private video checker",
      "clean dead videos youtube playlist",
    ],
    widgetHeading: "Locate deleted & private slots",
    widgetHint:
      "Paste a public playlist URL or ID to isolate every unavailable, private, or deleted video entry.",
    highlights: [
      {
        label: "Keeps dead slots visible",
        detail: "Unlike naive search tools that drop empty rows, every unavailable slot stays surfaced for cleanup.",
      },
      {
        label: "Distinguishes legitimate titles",
        detail: "Checks video ID and availability status so real videos with 'deleted' in the title aren't falsely flagged.",
      },
      {
        label: "Audit-ready CSV export",
        detail: "Export exact slot positions and video IDs before pruning or replacing missing references.",
      },
    ],
    workflowSteps: [
      {
        step: "01",
        title: "Scan your playlist entries",
        body: "Paste a public playlist URL or ID and expand up to 250 entries to uncover hidden gaps throughout the list.",
      },
      {
        step: "02",
        title: "Isolate unavailable slots",
        body: "Filter straight to Deleted, Private, or metadata-unavailable entries along with their playlist index and video ID.",
      },
      {
        step: "03",
        title: "Rebuild a clean playlist safely",
        body: "Export the report for manual replacement, or copy only available, kept videos to a new private playlist in VidList Pro Library.",
      },
    ],
    faqs: [
      {
        question: "Can this tool recover the original title of a deleted YouTube video?",
        answer:
          "YouTube removes titles and descriptions from its API once a video is deleted or made private. However, we preserve the entry's video ID and playlist position so you can look up references or remove the dead slot cleanly.",
      },
      {
        question: "Why does YouTube say 'Unavailable videos are hidden'?",
        answer:
          "YouTube's default web view collapses deleted and private entries behind a banner, making it hard to see where gaps sit. This scanner lists each unavailable membership explicitly with its position.",
      },
      {
        question: "Will a video titled 'My Deleted Video Explained' be flagged?",
        answer:
          "No. We inspect YouTube's status and metadata availability signals alongside canonical deleted/private markers rather than matching arbitrary keywords in normal video titles.",
      },
      {
        question: "How do I remove dead videos from a large private playlist?",
        answer:
          "Sign in to VidList Pro Library to import your full private playlist, filter by unavailable items, mark them for removal, and generate a verified copy excluding every dead link.",
      },
    ],
    waitlistPitch: {
      heading: "Prune dead videos from private playlists in one clean pass",
      body: "VidList Pro Library imports private playlists read-only, isolates unavailable items alongside AI triage evidence, and copies your clean list safely.",
    },
    relatedSlugs: [
      "find-duplicate-youtube-playlist-videos",
      "export-youtube-playlist-to-csv",
      "pockettube-alternative-playlist-cleanup",
    ],
  },
  {
    slug: "sort-youtube-playlist-by-duration",
    mode: "sort-duration",
    badge: "TOOL 04 // DURATION SORT",
    shortName: "Sort Playlist by Duration",
    h1: "Sort a YouTube Playlist by Video Duration",
    subtitle:
      "Order any public YouTube playlist from shortest to longest—or longest to shortest—without dragging videos one by one.",
    metaTitle: "Sort YouTube Playlist by Duration (Shortest or Longest First) · VidList Pro",
    metaDescription:
      "Sort any public YouTube playlist from shortest to longest or longest to shortest video duration, filter by keyword, and export to CSV.",
    keywords: [
      "sort youtube playlist by duration",
      "order youtube playlist shortest to longest",
      "youtube playlist duration sorter",
      "sort playlist by length",
    ],
    widgetHeading: "Sort playlist items by length",
    widgetHint:
      "Paste a public playlist URL or ID to rank videos by exact duration, newest upload, or original playlist order.",
    highlights: [
      {
        label: "Numeric duration sorting",
        detail: "Parses ISO-8601 durations accurately across seconds, minutes, hours, and multi-hour streams.",
      },
      {
        label: "Instant direction toggle",
        detail: "Flip between Shortest first for quick wins and Longest first for deep-dive sessions.",
      },
      {
        label: "Combine with keyword filter",
        detail: "Narrow down to one topic or creator and sort only the matching clips by runtime.",
      },
    ],
    workflowSteps: [
      {
        step: "01",
        title: "Load the playlist",
        body: "Paste your YouTube playlist link or ID and load up to 250 items for accurate cross-page ranking.",
      },
      {
        step: "02",
        title: "Pick Shortest or Longest first",
        body: "Sort numerically by video length—videos with unknown or unavailable durations are placed cleanly at the bottom.",
      },
      {
        step: "03",
        title: "Watch or export the sorted queue",
        body: "Open videos straight from the sorted list or export the ordered table to CSV or Markdown.",
      },
    ],
    faqs: [
      {
        question: "Why doesn't YouTube let you sort playlists by duration natively?",
        answer:
          "YouTube's native playlist menu only offers manual order, date added, date published, and popularity. Sorting by exact runtime requires reading video duration metadata from the YouTube Data API.",
      },
      {
        question: "Does sorting here change the order on YouTube?",
        answer:
          "No. Sorting happens instantly in read-only mode so you never risk scrambling a curated playlist order.",
      },
      {
        question: "How are multi-hour livestreams or shorts handled?",
        answer:
          "All durations are converted to exact seconds—so a 45-second Short, a 12-minute tutorial, and a 3-hour lecture sort in true numerical order.",
      },
      {
        question: "Can I sort private playlists with more than 250 videos?",
        answer:
          "Yes. Connect your account in VidList Pro Library to import full snapshots of private playlists and sort numerically across every saved item.",
      },
    ],
    waitlistPitch: {
      heading: "Sort and triage 1,000-video private playlists effortlessly",
      body: "VidList Pro Library sorts entire snapshots by numeric duration, publication date, creator, or availability—and never mutates your source list.",
    },
    relatedSlugs: [
      "youtube-playlist-length-calculator",
      "search-youtube-playlist-by-keyword",
      "export-youtube-playlist-to-csv",
    ],
  },
  {
    slug: "export-youtube-playlist-to-csv",
    mode: "export-csv",
    badge: "TOOL 05 // EXPORT",
    shortName: "Export Playlist to CSV",
    h1: "Export a YouTube Playlist to CSV or Markdown",
    subtitle:
      "Back up any public YouTube playlist into a clean spreadsheet-ready CSV or Markdown list with titles, URLs, channels, dates, and durations.",
    metaTitle: "Export YouTube Playlist to CSV & Markdown Free · VidList Pro",
    metaDescription:
      "Download any public YouTube playlist as a clean CSV spreadsheet or Markdown checklist with titles, video IDs, channels, URLs, and durations.",
    keywords: [
      "export youtube playlist to csv",
      "download youtube playlist list as csv",
      "backup youtube playlist titles",
      "youtube playlist to spreadsheet",
    ],
    widgetHeading: "Export playlist to CSV or Markdown",
    widgetHint:
      "Load a public playlist, optionally filter or sort the rows, and download a properly escaped CSV or Markdown file locally.",
    highlights: [
      {
        label: "RFC-4180 clean CSV",
        detail: "Commas, quotes, and line breaks in video titles are properly escaped for Excel, Google Sheets, and Notion.",
      },
      {
        label: "Complete metadata columns",
        detail: "Includes position, title, channel, video ID, watch URL, duration, added date, published date, and status.",
      },
      {
        label: "Markdown checklist mode",
        detail: "Export directly into Obsidian, Notion, or GitHub docs with clickable titles and metadata.",
      },
    ],
    workflowSteps: [
      {
        step: "01",
        title: "Load your playlist",
        body: "Paste a public playlist URL or ID and expand up to 250 entries so your backup captures the full queue.",
      },
      {
        step: "02",
        title: "Filter or sort before exporting",
        body: "Optionally narrow to a specific keyword, remove unavailable slots, or sort by duration before generating the file.",
      },
      {
        step: "03",
        title: "Download CSV or Markdown",
        body: "Click Download CSV or Download Markdown—the file is generated instantaneously in your browser with zero extra API calls.",
      },
    ],
    faqs: [
      {
        question: "What columns are included in the CSV export?",
        answer:
          "Each row contains Position, Title, Channel, Video ID, URL, Duration, Added At, Published At, and Availability Status—ready to open in Google Sheets, Excel, or Airtable.",
      },
      {
        question: "Does exporting respect my active search filter and sort order?",
        answer:
          "Yes. Both CSV and Markdown exports output the exact visible list you have filtered and sorted, so you can export only duplicates, only unavailable items, or a single topic.",
      },
      {
        question: "Is my playlist data saved on a server when I export?",
        answer:
          "No. The free tool fetches playlist metadata on demand and constructs the CSV/Markdown file directly in your browser.",
      },
      {
        question: "How do I back up a private playlist?",
        answer:
          "Private playlists require OAuth access. Join Early Access or open VidList Pro Library to import private playlists securely with one-click data deletion whenever you want.",
      },
    ],
    waitlistPitch: {
      heading: "Need durable backups for private playlists?",
      body: "VidList Pro Library keeps read-only snapshots of your private YouTube playlists, tracks unavailable changes over time, and lets you delete all stored data in one click.",
    },
    relatedSlugs: [
      "find-deleted-youtube-playlist-videos",
      "find-duplicate-youtube-playlist-videos",
      "search-youtube-playlist-by-keyword",
    ],
  },
  {
    slug: "search-youtube-playlist-by-keyword",
    mode: "search",
    badge: "TOOL 06 // SEARCH",
    shortName: "Search Playlist by Keyword",
    h1: "Search Inside a YouTube Playlist by Keyword",
    subtitle:
      "Find that one video buried inside a 200-video YouTube playlist by searching titles, descriptions, and uploader names instantaneously.",
    metaTitle: "Search Inside a YouTube Playlist by Keyword · VidList Pro",
    metaDescription:
      "Instantly search inside any public YouTube playlist by keyword across video titles, descriptions, and channel names. Free and fast.",
    keywords: [
      "search youtube playlist by keyword",
      "search inside youtube playlist",
      "find video in youtube playlist",
      "ctrl f youtube playlist",
    ],
    widgetHeading: "Search inside a playlist",
    widgetHint:
      "Load a public playlist, then type any keyword, creator name, or topic to filter matching videos with highlighted terms.",
    highlights: [
      {
        label: "Searches title, channel & description",
        detail: "Finds videos even when the topic only appears in the uploader name or description text.",
      },
      {
        label: "Matches uploader, not playlist owner",
        detail: "Uses the actual video creator metadata so curator names don't pollute search results.",
      },
      {
        label: "Instant keyboard filtering",
        detail: "Filter across up to 250 loaded videos with live match counts and highlighted keywords.",
      },
    ],
    workflowSteps: [
      {
        step: "01",
        title: "Load the playlist",
        body: "Paste any public YouTube playlist URL or ID. Expand up to 250 videos so Ctrl+F scrolling is no longer needed.",
      },
      {
        step: "02",
        title: "Filter by keyword or creator",
        body: "Type a tool name, concept, or channel name in the search field to narrow the list in real time.",
      },
      {
        step: "03",
        title: "Jump deeper with /search or Library",
        body: "Need transcript search inside a video? Open our full /search workbench, or import private playlists in VidList Pro Library.",
      },
    ],
    faqs: [
      {
        question: "Why can't I just press Ctrl+F on YouTube's playlist page?",
        answer:
          "YouTube lazy-loads playlist pages in chunks and hides descriptions on the playlist view. Searching through the API lets you match titles, uploaders, and descriptions across loaded items immediately.",
      },
      {
        question: "Can I also search inside a video's transcript?",
        answer:
          "Yes—open our full Free Playlist Search page at /search to inspect video transcripts and jump directly to matching timestamps.",
      },
      {
        question: "Does keyword search hide deleted videos by accident?",
        answer:
          "When your search box is empty, unavailable videos remain visible for cleanup. When you enter a keyword, only matching entries are displayed.",
      },
      {
        question: "What about searching my private playlists?",
        answer:
          "Sign in to VidList Pro Library for full-snapshot search across private playlists, combined with date, creator, duration, and review-status filters.",
      },
    ],
    waitlistPitch: {
      heading: "Search private playlists and triage with AI evidence",
      body: "VidList Pro Library indexes your full private playlist snapshots and lets you review stale tutorials with quoted evidence before keeping or removing.",
    },
    relatedSlugs: [
      "sort-youtube-playlist-by-duration",
      "youtube-playlist-length-calculator",
      "pockettube-alternative-playlist-cleanup",
    ],
  },
  {
    slug: "pockettube-alternative-playlist-cleanup",
    mode: "compare",
    badge: "TOOL 07 // WORKFLOW",
    shortName: "PocketTube Alternative for Cleanup",
    h1: "PocketTube Alternative for YouTube Playlist Cleanup",
    subtitle:
      "Clean, deduplicate, and triage bloated YouTube playlists without installing a browser extension or risking edits to your original list.",
    metaTitle: "PocketTube Alternative for YouTube Playlist Cleanup · VidList Pro",
    metaDescription:
      "Looking for a PocketTube alternative built for playlist cleanup? Inspect public playlists free or use VidList Pro Library for Focus Triage and verified private copies.",
    keywords: [
      "pockettube alternative",
      "youtube playlist manager without extension",
      "clean up youtube playlists",
      "organize large youtube playlists",
    ],
    widgetHeading: "Run a free playlist health audit",
    widgetHint:
      "Paste any public YouTube playlist URL or ID to audit duplicates, dead videos, total watch time, and top channels—no browser extension required.",
    highlights: [
      {
        label: "No browser extension required",
        detail: "Works cleanly in any desktop or mobile browser without DOM injection into YouTube.",
      },
      {
        label: "Read-only by default",
        detail: "Your source playlist is never mutated—cleanup builds a verified copy to a new private playlist.",
      },
      {
        label: "Built for Focus Triage",
        detail: "Keyboard-first Keep / Later / Remove workflow with optional AI evidence instead of subscription folders.",
      },
    ],
    workflowSteps: [
      {
        step: "01",
        title: "Audit a playlist right here",
        body: "Paste any public playlist link to inspect total length, duplicate count, unavailable videos, and top channels with zero setup.",
      },
      {
        step: "02",
        title: "Triage decisively in Library",
        body: "When you're ready for private playlists, import a durable snapshot and fly through Keep (K), Later (L), and Remove (R) decisions.",
      },
      {
        step: "03",
        title: "Copy clean results safely",
        body: "Approve a reviewed change plan that copies only your kept videos into a brand-new private playlist and verifies every item.",
      },
    ],
    faqs: [
      {
        question: "How is VidList Pro different from PocketTube?",
        answer:
          "PocketTube focuses on browser-extension folders for subscriptions and YouTube UI tweaks. VidList Pro is a dedicated web workspace built specifically for auditing, searching, triaging, and safely cleaning large YouTube playlists—without an extension.",
      },
      {
        question: "Does VidList Pro ever delete videos from my existing YouTube playlist?",
        answer:
          "No. VidList Pro connects read-only by default, and when you opt in to publish a cleaned playlist, it copies your kept items into a new private playlist while leaving your original intact.",
      },
      {
        question: "Can I use VidList Pro on multiple devices or browsers?",
        answer:
          "Because VidList Pro runs as a web app rather than a browser extension, your triage decisions and snapshots stay synced across browsers—and you can delete all stored data in one click.",
      },
      {
        question: "Does VidList Pro work on YouTube's Watch Later playlist?",
        answer:
          "YouTube's official API blocks third-party access to Watch Later for every compliant app. VidList Pro works on all custom public, unlisted, and private playlists you own.",
      },
    ],
    waitlistPitch: {
      heading: "Ready for keyboard-first Focus Triage & AI cleanup?",
      body: "Join Early Access to unlock durable private playlist snapshots, AI-assisted criteria review with quoted evidence, and verified copy to a new private playlist.",
    },
    relatedSlugs: [
      "find-duplicate-youtube-playlist-videos",
      "find-deleted-youtube-playlist-videos",
      "youtube-playlist-length-calculator",
    ],
  },
];

export const SEO_TOOLS_BY_SLUG: Record<string, SeoToolDefinition> = Object.fromEntries(
  SEO_TOOLS.map((tool) => [tool.slug, tool]),
);

export function getSeoToolBySlug(slug: string): SeoToolDefinition | null {
  return SEO_TOOLS_BY_SLUG[slug] ?? null;
}

export function getRelatedSeoTools(slug: string): SeoToolDefinition[] {
  const current = getSeoToolBySlug(slug);
  if (!current) return [];
  return current.relatedSlugs
    .map((relatedSlug) => SEO_TOOLS_BY_SLUG[relatedSlug])
    .filter((item): item is SeoToolDefinition => Boolean(item));
}
