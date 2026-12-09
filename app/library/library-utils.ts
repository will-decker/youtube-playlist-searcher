import type { Assessment, AiSuggestion, ReviewReference } from "@/lib/ai-review";
import { decisionLabels, type Decision, type ReviewItem } from "@/lib/library-review";

export const buttonBase =
  "inline-flex items-center justify-center gap-1.5 border-2 border-black px-3 py-2 font-bold text-sm bg-white hover:bg-lime-100 disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black";

export const controlBase =
  "w-full min-w-0 border-2 border-black bg-white px-3 py-2 text-sm focus:outline-2 focus:outline-offset-2 focus:outline-black disabled:opacity-50";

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
    badge: "bg-gray-100 text-gray-700 border border-gray-300",
    stripe: "bg-gray-300",
    bar: "bg-gray-200",
    button: "bg-white hover:bg-gray-100 text-black",
  },
  keep: {
    label: decisionLabels.keep,
    short: "Keep",
    badge: "bg-lime-200 text-lime-950 border border-lime-700",
    stripe: "bg-lime-500",
    bar: "bg-lime-400",
    button: "bg-lime-300 hover:bg-lime-400 text-black",
  },
  later: {
    label: decisionLabels.later,
    short: "Later",
    badge: "bg-sky-100 text-sky-950 border border-sky-700",
    stripe: "bg-sky-500",
    bar: "bg-sky-400",
    button: "bg-sky-100 hover:bg-sky-200 text-sky-950",
  },
  remove: {
    label: decisionLabels.remove,
    short: "Remove",
    badge: "bg-rose-100 text-rose-950 border border-rose-700",
    stripe: "bg-rose-500",
    bar: "bg-rose-400",
    button: "bg-rose-100 hover:bg-rose-200 text-rose-950",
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

export function postReview<T = { changed: number; protected: number; revision: number }>(
  body: Record<string, unknown>,
) {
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
