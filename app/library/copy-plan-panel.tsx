"use client";

import { useCallback, useEffect, useState } from "react";
import {
  estimateCopyDays,
  estimateCopyQuota,
  type ChangePlanStateResponse,
  type CopySourcePreset,
  type PlanPrivacy,
} from "@/lib/change-plans";
import type { ReviewResults } from "@/lib/library-review";
import {
  buttonBase,
  controlBase,
  decisionStyles,
  formatDuration,
  readJson,
  youtubeWatchUrl,
} from "./library-utils";

const YOUTUBE_WRITE_SCOPE = "https://www.googleapis.com/auth/youtube";

function postPlan<T = Record<string, unknown>>(body: Record<string, unknown>) {
  return fetch("/api/library/change-plans", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }).then((r) => readJson<T>(r, "Could not update change plan."));
}

const stateBadge: Record<string, { label: string; style: string }> = {
  draft: {
    label: "Preview draft · no writes yet",
    style: "bg-gray-100 text-gray-900 border-black",
  },
  queued: {
    label: "Queued",
    style: "bg-lime-100 text-lime-950 border-lime-700",
  },
  running: {
    label: "Copying to YouTube…",
    style: "bg-lime-300 text-black border-black",
  },
  verifying: {
    label: "Verifying destination on YouTube…",
    style: "bg-sky-200 text-sky-950 border-sky-700",
  },
  paused: {
    label: "Paused · resumable",
    style: "bg-amber-200 text-amber-950 border-amber-700",
  },
  complete: {
    label: "Complete & verified",
    style: "bg-lime-300 text-black border-black",
  },
  partial: {
    label: "Finished with some failed items",
    style: "bg-amber-100 text-amber-950 border-amber-700",
  },
  cancelled: {
    label: "Cancelled",
    style: "bg-gray-200 text-gray-800 border-gray-500",
  },
};

export default function CopyPlanPanel({
  playlist,
  playlistTitle,
  snapshot,
  summary,
  selectedIds,
  initialHasWriteScope,
}: {
  playlist: string;
  playlistTitle: string;
  snapshot: string;
  summary: ReviewResults["summary"] | null;
  selectedIds: string[];
  initialHasWriteScope: boolean;
}) {
  const [state, setState] = useState<ChangePlanStateResponse | null>(null);
  const [planChoice, setPlanChoice] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [creatingNew, setCreatingNew] = useState(false);

  // Draft builder form
  const [source, setSource] = useState<CopySourcePreset>(
    (summary?.keep ?? 0) > 0
      ? "keep"
      : selectedIds.length > 0
        ? "selected"
        : "keep_and_later",
  );
  const [title, setTitle] = useState(
    `${playlistTitle || "Playlist"} — Cleaned`.slice(0, 150),
  );
  const [description, setDescription] = useState(
    "Curated copy created with VidList Pro.",
  );
  const [privacy, setPrivacy] = useState<PlanPrivacy>("private");

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [confirmApprove, setConfirmApprove] = useState(false);
  const [autoPaused, setAutoPaused] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const load = useCallback(
    async (signal?: AbortSignal) => {
      const params = new URLSearchParams({
        playlist,
        status: statusFilter,
        page: String(page),
      });
      if (planChoice) params.set("plan", planChoice);
      const data = await fetch(`/api/library/change-plans?${params}`, {
        cache: "no-store",
        signal,
      }).then((r) =>
        readJson<ChangePlanStateResponse>(r, "Could not load copy plans."),
      );
      if (signal?.aborted) return;
      setState(data);
    },
    [playlist, planChoice, statusFilter, page],
  );

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    load(controller.signal)
      .catch((e) => {
        if (!controller.signal.aborted)
          setError(e instanceof Error ? e.message : "Could not load plans.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [load]);

  const plan = state?.plan ?? null;
  const active =
    !!plan && ["queued", "running", "verifying"].includes(plan.state);
  const hasWriteScope = state?.hasWriteScope ?? initialHasWriteScope;

  // Poll active copy / verification steps while tab is open.
  useEffect(() => {
    if (!active || !plan || autoPaused) return;
    let disposed = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try {
        await postPlan({ action: "step", plan: plan.id });
        if (!disposed) await load();
      } catch (e) {
        if (!disposed) {
          setError(
            e instanceof Error
              ? e.message
              : "Could not advance copy progress.",
          );
          setAutoPaused(true);
        }
      }
      if (!disposed) timer = setTimeout(tick, 1200);
    };
    timer = setTimeout(tick, 500);
    return () => {
      disposed = true;
      clearTimeout(timer);
    };
  }, [
    active,
    plan?.id,
    plan?.state,
    plan?.completed_items,
    plan?.failed_items,
    plan?.verified_items,
    load,
    autoPaused,
  ]);

  async function runAction(work: () => Promise<void>) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await work();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Action could not finish.");
      await load().catch(() => {});
    } finally {
      setBusy(false);
    }
  }

  async function authorizeWriteAccess() {
    await runAction(async () => {
      const callbackURL = `/library?playlist=${encodeURIComponent(playlist)}&tab=copy`;
      const response = await fetch("/api/auth/link-social", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: "google",
          scopes: [YOUTUBE_WRITE_SCOPE],
          callbackURL,
          errorCallbackURL: `${callbackURL}&write_auth=failed`,
        }),
      });
      const data = await readJson<{ url?: string }>(
        response,
        "Could not start YouTube write authorization.",
      );
      if (data.url) {
        window.location.assign(data.url);
      } else {
        await load();
      }
    });
  }

  async function createDraft() {
    await runAction(async () => {
      const created = await postPlan<{
        id: string;
        totalItems: number;
        skippedItems: number;
      }>({
        action: "draft",
        playlist,
        snapshot,
        source,
        title,
        description,
        privacy,
        ...(source === "selected" ? { ids: selectedIds } : {}),
      });
      setPlanChoice(created.id);
      setStatusFilter("all");
      setPage(1);
      setCreatingNew(false);
      setConfirmApprove(false);
      setNotice(
        `Preview ready: ${created.totalItems} videos queued for review${
          created.skippedItems
            ? ` (${created.skippedItems} unavailable entries skipped)`
            : ""
        }. Nothing has been written to YouTube yet.`,
      );
      await load();
    });
  }

  const keepCount = summary?.keep ?? 0;
  const keepAndLaterCount = (summary?.keep ?? 0) + (summary?.later ?? 0);
  const selectedCount = selectedIds.length;
  const estimatedCount =
    source === "keep"
      ? keepCount
      : source === "keep_and_later"
        ? keepAndLaterCount
        : selectedCount;
  const dailyLimit = state?.quota.limit ?? 8000;
  const remainingToday = state?.quota.remaining ?? dailyLimit;
  const estQuota = estimateCopyQuota(estimatedCount);
  const estDays = estimateCopyDays(estimatedCount, dailyLimit);
  const fitsToday = Math.max(0, Math.floor((remainingToday - 50) / 50));

  const showBuilder = creatingNew || !plan || plan.state === "cancelled";

  return (
    <div className="space-y-4">
      {/* Safety & Quota Header */}
      <div className="border-2 border-black bg-gray-50 p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wide px-2 py-0.5 bg-lime-300 border border-black">
              Safe Copy
            </span>
            <span className="text-sm font-bold">
              Creates a new YouTube playlist — source stays 100% untouched
            </span>
          </div>
          <p className="text-xs text-gray-600">
            Today’s write quota remaining:{" "}
            <strong className="text-black tabular-nums">
              {remainingToday.toLocaleString()} / {dailyLimit.toLocaleString()}{" "}
              units
            </strong>{" "}
            (~{fitsToday} videos fit today; larger copies pause cleanly and
            resume tomorrow without duplicates).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasWriteScope ? (
            <span className="text-xs font-bold px-2.5 py-1 bg-lime-100 text-lime-950 border border-lime-700">
              YouTube write access granted
            </span>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={authorizeWriteAccess}
              className={`${buttonBase} bg-amber-200 text-xs py-1.5`}
            >
              Grant YouTube write access
            </button>
          )}
          {plan && !showBuilder && !active && plan.state !== "paused" && (
            <button
              type="button"
              disabled={busy}
              onClick={() => setCreatingNew(true)}
              className={`${buttonBase} text-xs py-1.5`}
            >
              New copy plan
            </button>
          )}
        </div>
      </div>

      {!hasWriteScope && (
        <div className="border-2 border-amber-600 bg-amber-50 p-3.5 text-xs sm:text-sm space-y-1">
          <p className="font-bold text-amber-950">
            Your Google connection is currently read-only.
          </p>
          <p className="text-amber-900">
            You can build and inspect an exact copy preview below right now.
            When you’re ready to create the playlist on YouTube, click{" "}
            <strong>Grant YouTube write access</strong> to authorize playlist
            creation for this Google account.
          </p>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="border-2 border-red-700 bg-red-50 p-3 text-sm text-red-900"
        >
          {error}
        </div>
      )}
      {notice && (
        <p
          role="status"
          className="border-2 border-lime-700 bg-lime-50 p-3 text-sm"
        >
          {notice}
        </p>
      )}

      {/* Plan History Selector if past plans exist */}
      {state && state.plans.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <label className="flex items-center gap-2 font-bold">
            <span>Copy plan history</span>
            <select
              className={`${controlBase} w-auto py-1 text-xs font-normal`}
              value={creatingNew ? "__new__" : plan?.id || ""}
              onChange={(e) => {
                if (e.target.value === "__new__") {
                  setCreatingNew(true);
                } else {
                  setCreatingNew(false);
                  setPlanChoice(e.target.value);
                  setPage(1);
                  setAutoPaused(false);
                }
              }}
            >
              {creatingNew && <option value="__new__">New copy plan…</option>}
              {state.plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.destination_title} · {p.state} ({p.completed_items}/
                  {p.total_items})
                </option>
              ))}
            </select>
          </label>
          {creatingNew && plan && (
            <button
              type="button"
              className="underline font-bold"
              onClick={() => setCreatingNew(false)}
            >
              Back to latest plan
            </button>
          )}
        </div>
      )}

      {/* STEP 1: Copy Plan Builder */}
      {showBuilder ? (
        <section
          className="border-3 border-black bg-white p-5 shadow-neo space-y-5"
          aria-label="Build copy plan"
        >
          <div>
            <h3 className="font-display font-bold text-xl uppercase">
              1. Choose videos to copy into a new playlist
            </h3>
            <p className="text-xs text-gray-600 mt-1">
              Preview builds a frozen plan in your library first — nothing is
              created on YouTube until you review and approve it.
            </p>
          </div>

          <div
            className="grid sm:grid-cols-3 gap-3"
            role="radiogroup"
            aria-label="Videos to include"
          >
            {[
              {
                key: "keep" as const,
                title: "Keep / protect",
                desc: "Only videos you explicitly marked Keep",
                count: keepCount,
              },
              {
                key: "keep_and_later" as const,
                title: "Keep + Review later",
                desc: "Everything except Removal candidates & unreviewed",
                count: keepAndLaterCount,
              },
              {
                key: "selected" as const,
                title: "Selected in Browse",
                desc: "Exact entries checked in Visual Browse",
                count: selectedCount,
              },
            ].map((opt) => {
              const picked = source === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  role="radio"
                  aria-checked={picked}
                  onClick={() => setSource(opt.key)}
                  className={`text-left border-2 border-black p-3.5 transition-shadow ${
                    picked
                      ? "bg-lime-100 shadow-neo-sm ring-1 ring-black"
                      : "bg-white hover:bg-gray-50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-sm">{opt.title}</span>
                    <span className="font-display font-bold text-lg tabular-nums">
                      {opt.count}
                    </span>
                  </div>
                  <p className="text-xs text-gray-600 mt-1">{opt.desc}</p>
                </button>
              );
            })}
          </div>

          <div className="grid md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] gap-4">
            <div className="space-y-3">
              <label className="block text-xs font-bold uppercase tracking-wide">
                New YouTube playlist title
                <input
                  type="text"
                  maxLength={150}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className={`${controlBase} mt-1 font-normal normal-case`}
                  placeholder="My Cleaned Playlist"
                />
              </label>

              <label className="block text-xs font-bold uppercase tracking-wide">
                Description (optional)
                <textarea
                  rows={2}
                  maxLength={5000}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className={`${controlBase} mt-1 font-normal normal-case`}
                />
              </label>
            </div>

            <div className="space-y-3">
              <div className="space-y-1.5">
                <span className="block text-xs font-bold uppercase tracking-wide">
                  Destination visibility
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {(["private", "unlisted"] as const).map((p) => (
                    <button
                      key={p}
                      type="button"
                      aria-pressed={privacy === p}
                      onClick={() => setPrivacy(p)}
                      className={`border-2 border-black px-3 py-2 text-xs font-bold capitalize ${
                        privacy === p
                          ? "bg-black text-white"
                          : "bg-white hover:bg-lime-50"
                      }`}
                    >
                      {p === "private" ? "Private (safe)" : "Unlisted"}
                    </button>
                  ))}
                </div>
              </div>

              <div className="border-2 border-black bg-gray-50 p-3 text-xs space-y-1">
                <p className="font-bold">Estimated YouTube quota</p>
                <p className="tabular-nums text-sm font-display font-bold">
                  {estQuota.toLocaleString()} units
                  {estimatedCount > 0 ? ` · ~${estDays} ${estDays === 1 ? "day" : "days"}` : ""}
                </p>
                <p className="text-gray-600">
                  50 units to create playlist + 50 units per video + 1 unit per
                  50 entries to verify.
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t-2 border-gray-200">
            <span className="text-xs text-gray-600">
              {estimatedCount === 0
                ? "Choose a set with at least 1 entry to preview."
                : `Ready to preview ${estimatedCount} ${estimatedCount === 1 ? "entry" : "entries"} (unavailable IDs auto-skipped).`}
            </span>
            <button
              type="button"
              disabled={busy || estimatedCount === 0 || !title.trim().length}
              onClick={createDraft}
              className={`${buttonBase} bg-lime-400 shadow-neo-sm px-5 py-2.5`}
            >
              {busy ? "Building preview…" : "Preview copy plan (no writes)"}
            </button>
          </div>
        </section>
      ) : loading && !plan ? (
        <p role="status" className="text-sm text-gray-600 py-6">
          Loading change plan…
        </p>
      ) : (
        /* STEP 2 (Draft Preview) & STEP 3 (Live Execution / Verification) */
        <section
          className="border-3 border-black bg-white shadow-neo overflow-hidden"
          aria-label="Change plan details"
        >
          <div className="p-5 border-b-2 border-black bg-gray-50 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`text-xs font-bold px-2 py-0.5 border ${
                      stateBadge[plan.state]?.style ||
                      "bg-gray-100 border-black"
                    }`}
                  >
                    {stateBadge[plan.state]?.label || plan.state}
                  </span>
                  <span className="text-xs font-bold uppercase px-2 py-0.5 bg-white border border-black">
                    {plan.destination_privacy}
                  </span>
                </div>
                <h3 className="font-display font-bold text-2xl break-words">
                  {plan.destination_title}
                </h3>
                {plan.destination_description && (
                  <p className="text-xs text-gray-600 break-words">
                    {plan.destination_description}
                  </p>
                )}
              </div>

              {plan.destination_playlist_id && (
                <a
                  href={`https://www.youtube.com/playlist?list=${encodeURIComponent(plan.destination_playlist_id)}`}
                  target="_blank"
                  rel="noreferrer"
                  className={`${buttonBase} bg-lime-400 shadow-neo-sm text-xs shrink-0`}
                >
                  Open new playlist on YouTube ↗
                </a>
              )}
            </div>

            {/* Summary metrics */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <div className="border-2 border-black bg-white p-2.5">
                <span className="text-gray-500 block">Copied</span>
                <strong className="font-display text-lg tabular-nums">
                  {plan.completed_items} / {plan.total_items}
                </strong>
              </div>
              <div className="border-2 border-black bg-white p-2.5">
                <span className="text-gray-500 block">Verified on YouTube</span>
                <strong className="font-display text-lg tabular-nums">
                  {plan.verified_items}
                </strong>
              </div>
              <div className="border-2 border-black bg-white p-2.5">
                <span className="text-gray-500 block">Failed / Skipped</span>
                <strong className="font-display text-lg tabular-nums">
                  {plan.failed_items} / {plan.skipped_items}
                </strong>
              </div>
              <div className="border-2 border-black bg-white p-2.5">
                <span className="text-gray-500 block">Quota used / est.</span>
                <strong className="font-display text-lg tabular-nums">
                  {plan.quota_used.toLocaleString()} /{" "}
                  {plan.estimated_quota.toLocaleString()}
                </strong>
              </div>
            </div>

            {/* Progress bar when active or partially done */}
            {plan.state !== "draft" && (
              <div className="space-y-1">
                <progress
                  className="w-full h-3 accent-lime-600"
                  max={Math.max(plan.total_items, 1)}
                  value={plan.completed_items + plan.failed_items}
                  aria-label="Copy plan progress"
                />
                {active && (
                  <p className="text-xs text-gray-600">
                    {plan.state === "verifying"
                      ? "Checking the destination playlist on YouTube to verify every copied entry…"
                      : "Keep this page open (or run npm run worker) while entries copy sequentially."}
                  </p>
                )}
              </div>
            )}

            {plan.error_message && (
              <div
                role="alert"
                className="border-2 border-amber-700 bg-amber-50 p-3 text-sm text-amber-950"
              >
                {plan.error_message}
              </div>
            )}

            {/* Action controls per state */}
            {plan.state === "draft" && (
              <div className="space-y-3 pt-1">
                {!hasWriteScope ? (
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={authorizeWriteAccess}
                      className={`${buttonBase} bg-amber-200 shadow-neo-sm`}
                    >
                      Grant YouTube write access to apply
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        runAction(async () => {
                          await postPlan({ action: "cancel", plan: plan.id });
                          setCreatingNew(true);
                          await load();
                        })
                      }
                      className={buttonBase}
                    >
                      Discard draft
                    </button>
                  </div>
                ) : confirmApprove ? (
                  <div
                    role="alertdialog"
                    aria-label="Confirm YouTube playlist creation"
                    className="border-2 border-black bg-lime-50 p-4 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="text-sm space-y-0.5">
                      <p className="font-bold">
                        Create “{plan.destination_title}” ({plan.destination_privacy})
                        and copy {plan.total_items} videos?
                      </p>
                      <p className="text-xs text-gray-700">
                        Uses up to {plan.estimated_quota.toLocaleString()} quota
                        units. Your original playlist will NOT be changed.
                      </p>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          runAction(async () => {
                            await postPlan({ action: "approve", plan: plan.id });
                            setConfirmApprove(false);
                            setAutoPaused(false);
                            setNotice(
                              "Copy plan approved and started! Progress saves after every video.",
                            );
                            await load();
                          })
                        }
                        className={`${buttonBase} bg-lime-400 shadow-neo-sm`}
                      >
                        Yes, create &amp; copy now
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setConfirmApprove(false)}
                        className={buttonBase}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setConfirmApprove(true)}
                      className={`${buttonBase} bg-lime-400 shadow-neo-sm`}
                    >
                      Approve &amp; create {plan.destination_privacy} playlist (
                      {plan.total_items} videos)
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        runAction(async () => {
                          await postPlan({ action: "cancel", plan: plan.id });
                          setCreatingNew(true);
                          await load();
                        })
                      }
                      className={buttonBase}
                    >
                      Edit / discard draft
                    </button>
                  </div>
                )}
              </div>
            )}

            {plan.state === "paused" && (
              <div className="flex flex-wrap items-center gap-2">
                {plan.error_code === "write_scope" ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={authorizeWriteAccess}
                    className={`${buttonBase} bg-amber-200 shadow-neo-sm`}
                  >
                    Grant YouTube write access
                  </button>
                ) : null}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    runAction(async () => {
                      await postPlan({ action: "resume", plan: plan.id });
                      setAutoPaused(false);
                      await load();
                    })
                  }
                  className={`${buttonBase} bg-lime-400 shadow-neo-sm`}
                >
                  Resume copy
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    runAction(async () => {
                      await postPlan({ action: "cancel", plan: plan.id });
                      await load();
                    })
                  }
                  className={buttonBase}
                >
                  Cancel remaining
                </button>
              </div>
            )}

            {active && (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    runAction(async () => {
                      await postPlan({ action: "cancel", plan: plan.id });
                      await load();
                    })
                  }
                  className={`${buttonBase} text-xs py-1.5`}
                >
                  Stop &amp; cancel remaining
                </button>
              </div>
            )}
          </div>

          {/* Per-item operation outcomes */}
          <div className="p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-bold text-sm">
                {plan.state === "draft"
                  ? `Exact videos in this plan (${plan.total_items})`
                  : "Per-video copy & verification status"}
              </h4>
              {state && (
                <div className="flex flex-wrap gap-1.5 text-xs">
                  {(
                    [
                      ["all", "All", state.counts.all],
                      ["succeeded", "Copied", state.counts.succeeded],
                      ["failed", "Failed", state.counts.failed],
                      ["pending", "Pending", state.counts.pending],
                      ...(state.counts.uncertain > 0
                        ? [["uncertain", "Reconciling", state.counts.uncertain]]
                        : []),
                    ] as [string, string, number][]
                  ).map(([key, label, count]) => (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={statusFilter === key}
                      onClick={() => {
                        setStatusFilter(key);
                        setPage(1);
                      }}
                      className={`border border-black px-2 py-0.5 font-bold ${
                        statusFilter === key
                          ? "bg-black text-white"
                          : "bg-white hover:bg-lime-100"
                      }`}
                    >
                      {label} ({count})
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="divide-y divide-gray-200 border-2 border-black">
              {(state?.operations || []).map((op) => {
                const dur = formatDuration(op.duration_seconds);
                const decisionBadge =
                  decisionStyles[
                    (op.source_decision as keyof typeof decisionStyles) ||
                      "unreviewed"
                  ] || decisionStyles.unreviewed;
                return (
                  <div
                    key={op.seq}
                    className="p-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 bg-white"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-mono text-xs text-gray-400 w-7 shrink-0">
                        {op.seq + 1}.
                      </span>
                      {op.thumbnail && (
                        <img
                          src={op.thumbnail}
                          alt=""
                          loading="lazy"
                          className="w-16 aspect-video object-cover border border-black shrink-0 hidden sm:block"
                        />
                      )}
                      <div className="min-w-0">
                        <a
                          href={youtubeWatchUrl(op.video_id)}
                          target="_blank"
                          rel="noreferrer"
                          className="font-bold text-sm hover:underline line-clamp-1 break-words"
                        >
                          {op.title}
                        </a>
                        <p className="text-xs text-gray-500">
                          Original #{op.position + 1}
                          {op.uploader ? ` · ${op.uploader}` : ""}
                          {dur ? ` · ${dur}` : ""}
                        </p>
                        {op.error_message && (
                          <p className="text-xs text-red-700 font-medium mt-0.5">
                            {op.error_message}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 text-xs">
                      <span className={`px-2 py-0.5 font-bold ${decisionBadge.badge}`}>
                        {decisionBadge.short}
                      </span>
                      <span
                        className={`px-2 py-0.5 font-bold border ${
                          op.status === "succeeded"
                            ? op.verified
                              ? "bg-lime-300 border-black text-black"
                              : "bg-lime-100 border-lime-700 text-lime-950"
                            : op.status === "failed"
                              ? "bg-rose-100 border-rose-700 text-rose-950"
                              : op.status === "uncertain"
                                ? "bg-amber-100 border-amber-700 text-amber-950"
                                : "bg-gray-100 border-gray-400 text-gray-700"
                        }`}
                      >
                        {op.status === "succeeded"
                          ? op.verified
                            ? "Copied & verified"
                            : "Copied"
                          : op.status === "failed"
                            ? "Failed"
                            : op.status === "uncertain"
                              ? "Needs reconcile"
                              : "Queued"}
                      </span>
                    </div>
                  </div>
                );
              })}
              {state && state.operations.length === 0 && (
                <p className="p-6 text-center text-xs text-gray-500">
                  No operations match this filter.
                </p>
              )}
            </div>

            {state && state.totalOperations > state.pageSize && (
              <div className="flex items-center justify-between gap-2 text-xs pt-1">
                <button
                  type="button"
                  className={`${buttonBase} py-1.5 text-xs`}
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Previous
                </button>
                <span className="font-bold tabular-nums">
                  Page {page} of{" "}
                  {Math.max(1, Math.ceil(state.totalOperations / state.pageSize))}
                </span>
                <button
                  type="button"
                  className={`${buttonBase} py-1.5 text-xs`}
                  disabled={page * state.pageSize >= state.totalOperations}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </button>
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
}
