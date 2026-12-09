import type { Decision } from "./library-review";

export const framerReviewPurpose =
  "Build current Framer websites. Keep useful design fundamentals, accessible design, responsive layouts, typography, animation principles, and relevant inspiration. Flag unrelated topics and potentially superseded Framer workflows for my review; age alone is not a reason to remove a video.";
export const defaultReviewPurpose =
  "Keep videos that serve this playlist's topic and my learning goals. Preserve useful fundamentals regardless of age. Flag clear topic mismatches and specific compatibility concerns for review; do not infer obsolescence from age alone.";
export function purposeForPlaylist(title: string) {
  return `Review the playlist “${title.slice(0, 200)}”. ${defaultReviewPurpose}`;
}
export type ReviewCriteria = {
  title: string;
  purpose: string;
  revision: number;
  saved: boolean;
};
export type CriteriaProposal = {
  label: string;
  purpose: string;
  reason: string;
};
export type CriteriaScan = {
  proposals: CriteriaProposal[];
  summary: string;
  sampled: number;
  eligible: number;
  revision: number;
};
export const aiFlags = {
  relevant: "Fits your purpose",
  potentially_outdated: "Possibly outdated · verify",
  off_topic: "Possibly irrelevant",
  insufficient_evidence: "Needs more evidence",
} as const;
export type ReviewReference = {
  id: string;
  title: string;
  url: string;
  checkedAt: string;
  summary: string;
};
export type Assessment = {
  id: string;
  flag: keyof typeof aiFlags;
  suggestedDecision: Exclude<Decision, "unreviewed">;
  confidence: "low" | "medium" | "high";
  explanation: string;
  evidence: { field: "title" | "description" | "uploader"; quote: string }[];
  referenceIds: string[];
};
export type AiRun = {
  id: string;
  snapshot_id: string;
  purpose: string;
  model: string;
  state: "queued" | "running" | "paused" | "complete" | "cancelled";
  error_message: string | null;
  created_at: string;
  references: ReviewReference[];
  total: number;
  pending: number;
  ready: number;
  approved: number;
  dismissed: number;
  skipped: number;
  calls: number;
  input_tokens: number;
  output_tokens: number;
  criteria_changed: boolean;
  legacy_scope: boolean;
  queues: {
    attention: number;
    keep: number;
    later: number;
    remove: number;
    blocked: number;
  };
};
export type AiSuggestion = {
  playlist_item_id: string;
  title: string;
  description: string;
  uploader: string;
  published_at: string | null;
  added_at: string | null;
  duration_seconds: number | null;
  thumbnail: string | null;
  availability: string;
  position: number;
  video_id: string | null;
  status: "pending" | "ready" | "approved" | "dismissed" | "skipped";
  skip_reason: string | null;
  assessment: Assessment | null;
  decision: Decision;
  can_approve: boolean;
};
export type AiReviewState = {
  configured: boolean;
  run: AiRun | null;
  runs: { id: string; created_at: string; state: string; purpose: string }[];
  suggestions: AiSuggestion[];
  total: number;
  page: number;
  revision: number;
  snapshot: string | null;
  criteria: ReviewCriteria;
  pageSize: number;
};
