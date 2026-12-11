export const PLAYLIST_CREATE_QUOTA = 50;
export const PLAYLIST_ITEM_INSERT_QUOTA = 50;
export const MAX_PLAN_ITEMS = 5000;

export type CopySourcePreset = "keep" | "keep_and_later" | "selected";
export type PlanPrivacy = "private" | "unlisted";
export type PlanState =
  | "draft"
  | "queued"
  | "running"
  | "paused"
  | "verifying"
  | "complete"
  | "partial"
  | "cancelled";
export type OperationStatus =
  | "pending"
  | "uncertain"
  | "succeeded"
  | "failed"
  | "skipped";

export function estimateCopyQuota(itemCount: number) {
  if (itemCount <= 0) return 0;
  return (
    PLAYLIST_CREATE_QUOTA +
    itemCount * PLAYLIST_ITEM_INSERT_QUOTA +
    Math.ceil(itemCount / 50)
  );
}

export function estimateCopyDays(itemCount: number, dailyWriteBudget = 8000) {
  if (itemCount <= 0) return 0;
  const writeUnits = PLAYLIST_CREATE_QUOTA + itemCount * PLAYLIST_ITEM_INSERT_QUOTA;
  return Math.max(1, Math.ceil(writeUnits / Math.max(dailyWriteBudget, 50)));
}

export type ChangePlanSummary = {
  id: string;
  source_playlist_id: string;
  snapshot_id: string;
  kind: "copy_new_playlist";
  state: PlanState;
  destination_title: string;
  destination_description: string;
  destination_privacy: PlanPrivacy;
  destination_playlist_id: string | null;
  estimated_quota: number;
  quota_used: number;
  total_items: number;
  completed_items: number;
  failed_items: number;
  skipped_items: number;
  verified_items: number;
  error_code: string | null;
  error_message: string | null;
  approved_at: string | null;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
};

export type ChangeOperationRow = {
  seq: number;
  source_playlist_item_id: string;
  video_id: string;
  title: string;
  position: number;
  source_decision: string;
  status: OperationStatus;
  destination_playlist_item_id: string | null;
  verified: boolean;
  attempts: number;
  error_code: string | null;
  error_message: string | null;
  thumbnail?: string | null;
  uploader?: string;
  duration_seconds?: number | null;
};

export type ChangePlanStateResponse = {
  hasWriteScope: boolean;
  quota: {
    limit: number;
    projectUsed: number;
    userUsed: number;
    remaining: number;
  };
  plan: ChangePlanSummary | null;
  plans: Array<{
    id: string;
    state: PlanState;
    destination_title: string;
    destination_privacy: PlanPrivacy;
    destination_playlist_id: string | null;
    total_items: number;
    completed_items: number;
    failed_items: number;
    verified_items: number;
    created_at: string;
  }>;
  operations: ChangeOperationRow[];
  totalOperations: number;
  page: number;
  pageSize: number;
  counts: {
    all: number;
    pending: number;
    uncertain: number;
    succeeded: number;
    failed: number;
    skipped: number;
  };
};
