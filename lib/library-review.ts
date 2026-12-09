export const sortOptions = {
  position: "Playlist order",
  title: "Title · A–Z",
  uploader: "Creator · A–Z",
  published_desc: "Published · newest first",
  published_asc: "Published · oldest first",
  added_desc: "Added · newest first",
  added_asc: "Added · oldest first",
  duration_asc: "Duration · shortest first",
  duration_desc: "Duration · longest first",
} as const;

export const decisionLabels = {
  unreviewed: "Unreviewed",
  keep: "Keep / protect",
  later: "Review later",
  remove: "Removal candidate",
} as const;
export type Decision = keyof typeof decisionLabels;
export type ReviewFilters = {
  sort: keyof typeof sortOptions;
  availability: "all" | "available" | "unavailable";
  decision: "all" | Decision;
  duplicates: "all" | "duplicates";
  creator: string;
  duration: "all" | "short" | "medium" | "long" | "unknown";
  dateField: "published" | "added";
  from: string;
  to: string;
};
export const defaultFilters: ReviewFilters = {
  sort: "position",
  availability: "all",
  decision: "all",
  duplicates: "all",
  creator: "",
  duration: "all",
  dateField: "published",
  from: "",
  to: "",
};
export type ReviewItem = {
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
  duplicate_count: number;
};
export type ReviewResults = {
  items: ReviewItem[];
  total: number;
  page: number;
  pageSize: number;
  snapshot: string | null;
  revision: number;
  summary: Record<Decision | "total" | "unavailable" | "duplicates", number>;
  selectionIds?: string[];
};
