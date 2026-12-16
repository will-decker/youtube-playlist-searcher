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
  buttonPrimary,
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
    style: "bg-suite-elevated text-ink-primary border-suite-strong",
  },
  queued: {
    label: "Queued",
    style: "bg-triage-keep-tint text-[#4ADE80] border-triage-keep/40",
  },
  running: {
    label: "Copying to YouTube…",
    style: "bg-signal-tint text-[#FF7A56] border-signal/50",
  },
  verifying: {
    label: "Verifying destination on YouTube…",
    style: "bg-triage-later-tint text-[#7DD3FC] border-triage-later/40",
  },
  paused: {
    label: "Paused · resumable",
    style: "bg-triage-warn-tint text-[#FBBF24] border-triage-warn/45",
  },
  complete: {
    label: "Complete & verified",
    style: "bg-triage-keep-tint text-[#4ADE80] border-triage-keep/50",
  },
  partial: {
    label: "Finished with some failed items",
    style: "bg-triage-warn-tint text-[#FBBF24] border-triage-warn/45",
  },
  cancelled: {
    label: "Cancelled",
    style: "bg-suite-elevated text-ink-secondary border-suite-hairline",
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
      <div className="rounded-xl border border-suite-hairline bg-suite-surface p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold px-2 py-0.5 rounded-md bg-triage-keep-tint text-[#4ADE80] border border-triage-keep/40">
              Safe Copy
            </span>
            <span className="text-sm font-semibold text-ink-primary">
              Creates a new YouTube playlist — source stays 100% untouched
            </span>
          </div>
          <p className="text-xs text-ink-secondary">
            Today’s write quota remaining:{" "}
            <strong className="text-ink-primary font-mono tabular-nums">
              {remainingToday.toLocaleString()} / {dailyLimit.toLocaleString()}{" "}
              units
            </strong>{" "}
            (~{fitsToday} videos fit today; larger copies pause cleanly and
            resume tomorrow without duplicates).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasWriteScope ? (
            <span className="text-xs font-medium px-2.5 py-1 rounded-md bg-triage-keep-tint text-[#4ADE80] border border-triage-keep/40">
              YouTube write access granted
            </span>
          ) : (
            <button
              type="button"
              disabled={busy}
              onClick={authorizeWriteAccess}
              className="inline-flex items-center justify-center min-h-[44px] sm:min-h-[34px] rounded-lg border border-triage-warn/50 bg-triage-warn-tint hover:bg-[#3A2B12] px-3 py-1.5 text-xs font-semibold text-[#FBBF24] transition-colors duration-150 disabled:opacity-40"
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
        <div className="rounded-xl border border-triage-warn/45 bg-triage-warn-tint p-3.5 text-xs sm:text-sm space-y-1">
          <p className="font-semibold text-[#FBBF24]">
            Your Google connection is currently read-only.
          </p>
          <p className="text-ink-primary/85">
            You can build and inspect an exact copy preview below right now.
            When you’re ready to create the playlist on YouTube, click{" "}
            <strong className="text-ink-primary">
              Grant YouTube write access
            </strong>{" "}
            to authorize playlist creation for this Google account.
          </p>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-triage-remove/45 bg-triage-remove-tint p-3.5 text-sm text-[#FDA4AF]"
        >
          {error}
        </div>
      )}
      {notice && (
        <p
          role="status"
          className="rounded-xl border border-triage-keep/40 bg-triage-keep-tint p-3.5 text-sm text-[#4ADE80]"
        >
          {notice}
        </p>
      )}

      {/* Plan History Selector if past plans exist */}
      {state && state.plans.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <label className="flex items-center gap-2 font-medium text-ink-secondary">
            <span>Copy plan history</span>
            <select
              className={`${controlBase} w-auto py-1 text-xs min-h-[44px] sm:min-h-[34px]`}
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
              className="inline-flex items-center min-h-[44px] sm:min-h-0 underline underline-offset-4 font-medium text-ink-secondary hover:text-ink-primary"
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
          className="rounded-xl border border-suite-hairline bg-suite-surface p-5 sm:p-6 space-y-5"
          aria-label="Build copy plan"
        >
          <div>
            <h3 className="font-display font-bold text-xl tracking-[-0.02em] text-ink-primary">
              1. Choose videos to copy into a new playlist
            </h3>
            <p className="text-xs text-ink-secondary mt-1">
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
                  className={`text-left rounded-xl border p-4 transition-colors duration-150 ${
                    picked
                      ? "border-signal bg-signal-tint/55"
                      : "border-suite-hairline bg-suite-sidebar hover:border-suite-strong hover:bg-suite-elevated"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm text-ink-primary">
                      {opt.title}
                    </span>
                    <span className="font-mono font-semibold text-base tabular-nums text-ink-primary">
                      {opt.count}
                    </span>
                  </div>
                  <p className="text-xs text-ink-secondary mt-1.5 leading-relaxed">
                    {opt.desc}
                  </p>
                </button>
              );
            })}
          </div>

          <div className="grid md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] gap-4">
            <div className="space-y-3">
              <label className="block text-xs font-medium text-ink-secondary">
                New YouTube playlist title
                <input
                  type="text"
                  maxLength={150}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className={`${controlBase} mt-1.5`}
                  placeholder="My Cleaned Playlist"
                />
              </label>

              <label className="block text-xs font-medium text-ink-secondary">
                Description (optional)
                <textarea
                  rows={2}
                  maxLength={5000}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className={`${controlBase} mt-1.5`}
                />
              </label>
            </div>

            <div className="space-y-3">
              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-ink-secondary">
                  Destination visibility
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {(["private", "unlisted"] as const).map((p) => (
                    <button
                      key={p}
                      type="button"
                      aria-pressed={privacy === p}
                      onClick={() => setPrivacy(p)}
                      className={`min-h-[44px] sm:min-h-[38px] rounded-lg border px-3 py-2 text-xs font-medium transition-colors duration-150 ${
                        privacy === p
                          ? "border-signal bg-signal-tint/60 text-ink-primary"
                          : "border-suite-hairline bg-suite-sidebar text-ink-secondary hover:text-ink-primary hover:border-suite-strong"
                      }`}
                    >
                      {p === "private" ? "Private (safe)" : "Unlisted"}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-lg border border-suite-subtle bg-suite-sidebar p-3.5 text-xs space-y-1">
                <p className="font-medium text-ink-secondary">
                  Estimated YouTube quota
                </p>
                <p className="tabular-nums text-sm font-mono font-semibold text-ink-primary">
                  {estQuota.toLocaleString()} units
                  {estimatedCount > 0
                    ? ` · ~${estDays} ${estDays === 1 ? "day" : "days"}`
                    : ""}
                </p>
                <p className="text-ink-secondary leading-relaxed">
                  50 units to create playlist + 50 units per video + 1 unit per
                  50 entries to verify.
                </p>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-suite-subtle">
            <span className="text-xs text-ink-secondary">
              {estimatedCount === 0
                ? "Choose a set with at least 1 entry to preview."
                : `Ready to preview ${estimatedCount} ${estimatedCount === 1 ? "entry" : "entries"} (unavailable IDs auto-skipped).`}
            </span>
            <button
              type="button"
              disabled={busy || estimatedCount === 0 || !title.trim().length}
              onClick={createDraft}
              className={`${buttonPrimary} px-5 py-2.5`}
            >
              {busy ? "Building preview…" : "Preview copy plan (no writes)"}
            </button>
          </div>
        </section>
      ) : loading && !plan ? (
        <p role="status" className="text-sm text-ink-secondary py-6">
          Loading change plan…
        </p>
      ) : (
        /* STEP 2 (Draft Preview) & STEP 3 (Live Execution / Verification) */
        <section
          className="rounded-xl border border-suite-hairline bg-suite-surface overflow-hidden"
          aria-label="Change plan details"
        >
          <div className="p-5 border-b border-suite-subtle bg-suite-sidebar space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`text-xs font-medium px-2 py-0.5 rounded-md border ${
                      stateBadge[plan.state]?.style ||
                      "bg-suite-elevated text-ink-primary border-suite-hairline"
                    }`}
                  >
                    {stateBadge[plan.state]?.label || plan.state}
                  </span>
                  <span className="text-xs font-mono uppercase px-2 py-0.5 rounded-md bg-suite-elevated text-ink-secondary border border-suite-hairline">
                    {plan.destination_privacy}
                  </span>
                </div>
                <h3 className="font-display font-bold text-2xl tracking-[-0.02em] text-ink-primary break-words">
                  {plan.destination_title}
                </h3>
                {plan.destination_description && (
                  <p className="text-xs text-ink-secondary break-words">
                    {plan.destination_description}
                  </p>
                )}
              </div>

              {plan.destination_playlist_id && (
                <a
                  href={`https://www.youtube.com/playlist?list=${encodeURIComponent(plan.destination_playlist_id)}`}
                  target="_blank"
                  rel="noreferrer"
                  className={`${buttonPrimary} text-xs shrink-0`}
                >
                  Open new playlist on YouTube ↗
                </a>
              )}
            </div>

            {/* Summary metrics — single divided strip (no nested card walls) */}
            <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-suite-subtle rounded-lg border border-suite-hairline bg-suite-surface text-xs">
              <div className="p-3">
                <span className="text-ink-secondary block">Copied</span>
                <strong className="font-mono text-base font-semibold text-ink-primary tabular-nums mt-0.5 block">
                  {plan.completed_items} / {plan.total_items}
                </strong>
              </div>
              <div className="p-3">
                <span className="text-ink-secondary block">
                  Verified on YouTube
                </span>
                <strong className="font-mono text-base font-semibold text-[#4ADE80] tabular-nums mt-0.5 block">
                  {plan.verified_items}
                </strong>
              </div>
              <div className="p-3">
                <span className="text-ink-secondary block">Failed / Skipped</span>
                <strong className="font-mono text-base font-semibold text-ink-primary tabular-nums mt-0.5 block">
                  {plan.failed_items} / {plan.skipped_items}
                </strong>
              </div>
              <div className="p-3">
                <span className="text-ink-secondary block">Quota used / est.</span>
                <strong className="font-mono text-base font-semibold text-ink-primary tabular-nums mt-0.5 block">
                  {plan.quota_used.toLocaleString()} /{" "}
                  {plan.estimated_quota.toLocaleString()}
                </strong>
              </div>
            </div>

            {/* Progress bar when active or partially done */}
            {plan.state !== "draft" && (
              <div className="space-y-1.5">
                <progress
                  className="w-full h-2"
                  max={Math.max(plan.total_items, 1)}
                  value={plan.completed_items + plan.failed_items}
                  aria-label="Copy plan progress"
                />
                {active && (
                  <p className="text-xs text-ink-secondary">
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
                className="rounded-lg border border-triage-warn/45 bg-triage-warn-tint p-3 text-sm text-[#FBBF24]"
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
                      className="inline-flex items-center justify-center min-h-[44px] sm:min-h-[36px] rounded-lg border border-triage-warn/50 bg-triage-warn-tint hover:bg-[#3A2B12] px-4 py-2 text-sm font-semibold text-[#FBBF24] transition-colors duration-150"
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
                    className="rounded-lg border border-signal/50 bg-suite-surface p-4 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="text-sm space-y-0.5">
                      <p className="font-semibold text-ink-primary">
                        Create “{plan.destination_title}” (
                        {plan.destination_privacy}) and copy {plan.total_items}{" "}
                        videos?
                      </p>
                      <p className="text-xs text-ink-secondary">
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
                            await postPlan({
                              action: "approve",
                              plan: plan.id,
                            });
                            setConfirmApprove(false);
                            setAutoPaused(false);
                            setNotice(
                              "Copy plan approved and started! Progress saves after every video.",
                            );
                            await load();
                          })
                        }
                        className={buttonPrimary}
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
                      className={buttonPrimary}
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
                    className="inline-flex items-center justify-center min-h-[44px] sm:min-h-[36px] rounded-lg border border-triage-warn/50 bg-triage-warn-tint hover:bg-[#3A2B12] px-4 py-2 text-sm font-semibold text-[#FBBF24] transition-colors duration-150"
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
                  className={buttonPrimary}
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
              <h4 className="font-semibold text-sm text-ink-primary">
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
                      className={`inline-flex items-center min-h-[44px] sm:min-h-[32px] rounded-md border px-3 sm:px-2.5 py-1 font-medium transition-colors duration-150 ${
                        statusFilter === key
                          ? "border-suite-strong bg-suite-raised text-ink-primary"
                          : "border-suite-subtle bg-suite-sidebar text-ink-secondary hover:text-ink-primary"
                      }`}
                    >
                      {label} ({count})
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="divide-y divide-suite-subtle rounded-lg border border-suite-subtle overflow-hidden">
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
                    className="p-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 bg-suite-sidebar"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="font-mono text-xs text-ink-secondary w-7 shrink-0">
                        {op.seq + 1}.
                      </span>
                      {op.thumbnail && (
                        <img
                          src={op.thumbnail}
                          alt=""
                          loading="lazy"
                          className="w-16 aspect-video object-cover rounded border border-suite-hairline shrink-0 hidden sm:block"
                        />
                      )}
                      <div className="min-w-0">
                        <a
                          href={youtubeWatchUrl(op.video_id)}
                          target="_blank"
                          rel="noreferrer"
                          className="font-medium text-sm text-ink-primary hover:text-[#FF7A56] line-clamp-1 break-words transition-colors duration-150"
                        >
                          {op.title}
                        </a>
                        <p className="text-xs text-ink-secondary">
                          Original #{op.position + 1}
                          {op.uploader ? ` · ${op.uploader}` : ""}
                          {dur ? ` · ${dur}` : ""}
                        </p>
                        {op.error_message && (
                          <p className="text-xs text-[#FDA4AF] font-medium mt-0.5">
                            {op.error_message}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 text-xs">
                      <span
                        className={`px-2 py-0.5 rounded-md font-medium ${decisionBadge.badge}`}
                      >
                        {decisionBadge.short}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-md font-medium border ${
                          op.status === "succeeded"
                            ? op.verified
                              ? "bg-triage-keep-tint border-triage-keep/50 text-[#4ADE80]"
                              : "bg-triage-keep-tint border-triage-keep/35 text-[#4ADE80]"
                            : op.status === "failed"
                              ? "bg-triage-remove-tint border-triage-remove/45 text-[#FDA4AF]"
                              : op.status === "uncertain"
                                ? "bg-triage-warn-tint border-triage-warn/45 text-[#FBBF24]"
                                : "bg-suite-elevated border-suite-hairline text-ink-secondary"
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
                <p className="p-6 text-center text-xs text-ink-secondary bg-suite-sidebar">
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
                <span className="font-mono text-ink-secondary tabular-nums">
                  Page {page} of{" "}
                  {Math.max(
                    1,
                    Math.ceil(state.totalOperations / state.pageSize),
                  )}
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
