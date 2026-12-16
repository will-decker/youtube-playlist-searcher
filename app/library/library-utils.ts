import type { Assessment, AiSuggestion, ReviewReference } from "@/lib/ai-review";
import { decisionLabels, type Decision, type ReviewItem } from "@/lib/library-review";

export const buttonBase =
  "inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-[36px] rounded-lg border border-suite-hairline bg-suite-elevated px-3.5 py-2 font-medium text-sm text-ink-primary hover:bg-suite-raised hover:border-suite-strong transition-colors duration-150 disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal";

export const buttonPrimary =
  "inline-flex items-center justify-center gap-1.5 min-h-[44px] sm:min-h-[36px] rounded-lg border border-signal bg-signal px-4 py-2 font-semibold text-sm text-suite-canvas hover:bg-signal-hover hover:border-signal-hover transition-colors duration-150 disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal";

export const controlBase =
  "w-full min-w-0 min-h-[44px] sm:min-h-[38px] rounded-lg border border-suite-hairline bg-suite-sidebar px-3 py-2 text-sm text-ink-primary placeholder:text-ink-muted hover:border-suite-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal focus-visible:border-signal transition-colors duration-150 disabled:opacity-50";

export const decisionStyles: Record<
  Decision,
  {
    label: string;
    short: string;
    badge: string;
    stripe: string;
    bar: string;
    button: string;
  }
> = {
  unreviewed: {
    label: decisionLabels.unreviewed,
    short: "Unreviewed",
    badge: "bg-suite-elevated text-ink-secondary border border-suite-hairline",
    stripe: "bg-suite-strong",
    bar: "bg-suite-strong",
    button:
      "bg-suite-elevated hover:bg-suite-raised text-ink-primary border-suite-hairline hover:border-suite-strong",
  },
  keep: {
    label: decisionLabels.keep,
    short: "Keep",
    badge: "bg-triage-keep-tint text-[#4ADE80] border border-triage-keep/40",
    stripe: "bg-triage-keep",
    bar: "bg-triage-keep",
    button:
      "bg-triage-keep-tint hover:bg-[#143929] text-ink-primary border-triage-keep/45 hover:border-triage-keep",
  },
  later: {
    label: decisionLabels.later,
    short: "Later",
    badge: "bg-triage-later-tint text-[#7DD3FC] border border-triage-later/40",
    stripe: "bg-triage-later",
    bar: "bg-triage-later",
    button:
      "bg-triage-later-tint hover:bg-[#133247] text-ink-primary border-triage-later/45 hover:border-triage-later",
  },
  remove: {
    label: decisionLabels.remove,
    short: "Remove",
    badge: "bg-triage-remove-tint text-[#FDA4AF] border border-triage-remove/40",
    stripe: "bg-triage-remove",
    bar: "bg-triage-remove",
    button:
      "bg-triage-remove-tint hover:bg-[#3F1923] text-ink-primary border-triage-remove/45 hover:border-triage-remove",
  },
};

export function formatDate(value: string | null | undefined) {
  return value
    ? new Intl.DateTimeFormat("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
        timeZone: "UTC",
      }).format(new Date(value))
    : "Unknown";
}

export function formatYear(value: string | null | undefined) {
  return value ? String(new Date(value).getUTCFullYear()) : null;
}

export function formatDuration(seconds: number | null | undefined) {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds))
    return null;
  const total = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  return hrs > 0
    ? `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`
    : `${mins}:${String(secs).padStart(2, "0")}`;
}

export function youtubeWatchUrl(videoId: string) {
  return `https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`;
}

export function youtubeEmbedUrl(videoId: string, autoplay = true) {
  const params = new URLSearchParams({ rel: "0" });
  if (autoplay) params.set("autoplay", "1");
  return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}?${params}`;
}

export async function readJson<T>(
  response: Response,
  fallback = "The request could not be completed.",
): Promise<T> {
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || fallback);
  return data;
}

export function postAiReview<T = Record<string, unknown>>(
  body: Record<string, unknown>,
) {
  return fetch("/api/library/ai-review", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).then((r) => readJson<T>(r, "Could not complete AI review action."));
}

export function postReview<
  T = { changed: number; protected: number; revision: number },
>(body: Record<string, unknown>) {
  return fetch("/api/library/review", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).then((r) => readJson<T>(r, "Could not save review decision."));
}

export type TriageItem = {
  playlist_item_id: string;
  video_id: string | null;
  position: number;
  title: string;
  description: string;
  uploader: string;
  published_at: string | null;
  added_at: string | null;
  duration_seconds: number | null;
  thumbnail: string | null;
  availability: string;
  decision: Decision;
  duplicate_count?: number;
  aiStatus?: AiSuggestion["status"];
  aiSkipReason?: string | null;
  assessment?: Assessment | null;
  canApproveAi?: boolean;
  references?: ReviewReference[];
};

export function fromReviewItem(item: ReviewItem): TriageItem {
  return {
    playlist_item_id: item.playlist_item_id,
    video_id: item.video_id,
    position: item.position,
    title: item.title,
    description: item.description || "",
    uploader: item.uploader || "",
    published_at: item.published_at,
    added_at: item.added_at,
    duration_seconds: item.duration_seconds,
    thumbnail: item.thumbnail ?? null,
    availability: item.availability,
    decision: item.decision,
    duplicate_count: item.duplicate_count,
  };
}

export function fromAiSuggestion(
  item: AiSuggestion,
  references: ReviewReference[] = [],
): TriageItem {
  return {
    playlist_item_id: item.playlist_item_id,
    video_id: item.video_id,
    position: item.position,
    title: item.title,
    description: item.description || "",
    uploader: item.uploader || "",
    published_at: item.published_at ?? null,
    added_at: item.added_at ?? null,
    duration_seconds: item.duration_seconds ?? null,
    thumbnail: item.thumbnail ?? null,
    availability: item.availability || "available",
    decision: item.decision,
    aiStatus: item.status,
    aiSkipReason: item.skip_reason,
    assessment: item.assessment,
    canApproveAi: item.can_approve,
    references,
  };
}
