"use client";

import { useState } from "react";
import type { AiReviewState, CriteriaScan } from "@/lib/ai-review";
import {
  buttonBase,
  buttonPrimary,
  controlBase,
  postAiReview,
} from "./library-utils";

export default function AiCriteriaDrawer({
  playlist,
  snapshot,
  selectedIds,
  aiState,
  purpose,
  purposeRevision,
  purposeDirty,
  runChoice,
  open,
  onToggleOpen,
  onPurposeChange,
  onPurposeReset,
  onPurposeSaved,
  onRunStarted,
  onRunChoiceChange,
  onRefresh,
  onBusyChange,
}: {
  playlist: string;
  snapshot: string;
  selectedIds: string[];
  aiState: AiReviewState | null;
  purpose: string;
  purposeRevision: number;
  purposeDirty: boolean;
  runChoice: string;
  open: boolean;
  onToggleOpen: () => void;
  onPurposeChange: (value: string, revision?: number) => void;
  onPurposeReset: () => void;
  onPurposeSaved: (saved: { purpose: string; revision: number }) => void;
  onRunStarted: (runId: string) => void;
  onRunChoiceChange: (runId: string) => void;
  onRefresh: () => Promise<void>;
  onBusyChange?: (busy: boolean) => void;
}) {
  const [scan, setScan] = useState<CriteriaScan | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const run = aiState?.run ?? null;
  const active = !!run && ["queued", "running"].includes(run.state);
  const unfinished =
    !!run && ["queued", "running", "paused"].includes(run.state);
  const differentCriteria =
    !!run &&
    (run.criteria_changed ||
      run.legacy_scope ||
      purpose.trim() !== run.purpose);

  async function runAction(work: () => Promise<void>) {
    setBusy(true);
    onBusyChange?.(true);
    setError("");
    setNotice("");
    try {
      await work();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Action could not finish.");
      await onRefresh().catch(() => {});
    } finally {
      setBusy(false);
      onBusyChange?.(false);
    }
  }

  async function start(scope: "all" | "selected") {
    await runAction(async () => {
      const data = await postAiReview<{ id: string }>({
        action: "start",
        playlist,
        snapshot,
        purpose,
        purposeRevision,
        ...(scope === "selected" ? { ids: selectedIds } : {}),
      });
      setScan(null);
      setNotice(
        "AI review started. Your decisions only change when you choose or approve them.",
      );
      onRunStarted(data.id);
    });
  }

  return (
    <section
      className="rounded-xl border border-suite-hairline bg-suite-surface overflow-hidden"
      aria-label="AI review setup and status"
    >
      {/* Compact single-row status bar */}
      <div className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold px-2 py-0.5 rounded-md bg-suite-raised text-ink-primary border border-suite-strong shrink-0">
            AI Assist
          </span>
          {run ? (
            <p className="text-sm text-ink-secondary truncate">
              {active ? (
                <>
                  Analyzing{" "}
                  <strong className="text-ink-primary font-mono tabular-nums">
                    {run.total - run.pending}/{run.total}
                  </strong>
                  …
                </>
              ) : run.state === "paused" ? (
                <span className="text-[#FBBF24] font-medium">
                  Paused · {run.total - run.pending}/{run.total} processed
                </span>
              ) : differentCriteria ? (
                <span className="text-[#FBBF24] font-medium">
                  Criteria updated — start a fresh review to apply
                </span>
              ) : (
                <>
                  <strong className="text-ink-primary font-mono tabular-nums">
                    {run.queues.attention}
                  </strong>{" "}
                  need attention ·{" "}
                  <strong className="text-ink-primary font-mono tabular-nums">
                    {run.queues.keep}
                  </strong>{" "}
                  likely keeps ·{" "}
                  <span className="text-ink-secondary">
                    {run.approved + run.dismissed} reviewed
                  </span>
                </>
              )}
            </p>
          ) : (
            <p className="text-sm text-ink-secondary">
              {aiState?.configured === false
                ? "AI review is not configured on this server."
                : "Set playlist criteria to prioritize attention & likely keeps."}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {run?.state === "paused" && (
            <button
              type="button"
              disabled={busy}
              className={`${buttonBase} text-xs px-3 py-1.5`}
              onClick={() =>
                runAction(async () => {
                  await postAiReview({ action: "resume", run: run.id });
                  await onRefresh();
                })
              }
            >
              Resume
            </button>
          )}
          {unfinished && run && (
            <button
              type="button"
              disabled={busy}
              className={`${buttonBase} text-xs px-3 py-1.5`}
              onClick={() =>
                runAction(async () => {
                  await postAiReview({ action: "cancel", run: run.id });
                  await onRefresh();
                })
              }
            >
              Stop
            </button>
          )}
          <button
            type="button"
            aria-expanded={open}
            aria-controls="ai-criteria-drawer-body"
            onClick={onToggleOpen}
            className={`${buttonBase} text-xs px-3 py-1.5 font-mono ${
              open
                ? "bg-suite-raised border-suite-strong text-ink-primary"
                : "bg-suite-sidebar text-ink-primary"
            }`}
          >
            {open ? "Hide AI setup" : "Criteria & AI setup"}
          </button>
        </div>
      </div>

      {/* Live progress bar visible even when collapsed */}
      {active && run && (
        <div className="px-4 pb-3 space-y-1.5">
          <progress
            className="w-full h-1.5"
            value={run.total - run.pending}
            max={Math.max(run.total, 1)}
            aria-label="AI review progress"
          />
          <p className="text-xs text-ink-secondary">
            Keep this tab open (or run the worker) while batches finish. You can
            already triage completed cards below.
          </p>
        </div>
      )}

      {run?.error_message && !open && (
        <div className="px-4 pb-3">
          <p role="alert" className="text-xs font-medium text-[#FDA4AF]">
            {run.error_message}
          </p>
        </div>
      )}

      {/* Expanded setup drawer */}
      {open && (
        <div
          id="ai-criteria-drawer-body"
          className="border-t border-suite-subtle bg-suite-sidebar p-4 sm:p-5 space-y-4"
        >
          {error && (
            <div
              role="alert"
              className="rounded-lg border border-triage-remove/45 bg-triage-remove-tint p-3 text-sm text-[#FDA4AF]"
            >
              {error}
            </div>
          )}
          {notice && (
            <p
              role="status"
              className="rounded-lg border border-triage-keep/40 bg-triage-keep-tint p-3 text-sm text-[#4ADE80]"
            >
              {notice}
            </p>
          )}
          {differentCriteria && (
            <div
              role="status"
              className="rounded-lg border border-triage-warn/45 bg-triage-warn-tint p-3 text-sm space-y-1"
            >
              <p className="font-semibold text-[#FBBF24]">
                {run?.legacy_scope
                  ? "Earlier results used outdated review rules."
                  : "These suggestions were generated with different criteria."}
              </p>
              <p className="text-xs text-ink-primary/85">
                Save your criteria and start a new review to apply changes. Bulk
                approval of stale suggestions is disabled; your manual decisions
                stay intact.
              </p>
            </div>
          )}

          <div className="grid lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-5">
            {/* Left column: playlist purpose & scanner */}
            <div className="space-y-3">
              <label className="block text-sm font-semibold text-ink-primary">
                Playlist purpose
                {aiState?.criteria.title ? ` · ${aiState.criteria.title}` : ""}
                <textarea
                  className={`${controlBase} mt-2 font-normal bg-suite-canvas`}
                  rows={3}
                  maxLength={1500}
                  value={purpose}
                  disabled={unfinished || busy}
                  onChange={(e) => onPurposeChange(e.target.value)}
                />
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  className={buttonBase}
                  disabled={
                    busy ||
                    unfinished ||
                    purpose.trim().length < 20 ||
                    (aiState?.criteria.saved &&
                      !purposeDirty &&
                      purpose.trim() === aiState.criteria.purpose)
                  }
                  onClick={() =>
                    runAction(async () => {
                      const saved = await postAiReview<{
                        purpose: string;
                        revision: number;
                      }>({
                        action: "save_purpose",
                        playlist,
                        purpose,
                        purposeRevision,
                      });
                      setScan(null);
                      onPurposeSaved(saved);
                      setNotice("Criteria saved for this playlist.");
                    })
                  }
                >
                  Save criteria
                </button>
                <button
                  type="button"
                  className={buttonBase}
                  disabled={busy || unfinished || !aiState?.configured}
                  onClick={() =>
                    runAction(async () => {
                      const result = await postAiReview<CriteriaScan>({
                        action: "scan_criteria",
                        playlist,
                        snapshot,
                        purpose,
                        purposeRevision,
                      });
                      setScan(result);
                      setNotice(
                        "Pick one of the three suggested directions below, tweak if needed, then save or start a review.",
                      );
                    })
                  }
                >
                  {busy ? "Scanning…" : "Suggest criteria with AI"}
                </button>
                {aiState && purpose.trim() !== aiState.criteria.purpose && (
                  <button
                    type="button"
                    className="text-xs font-medium text-ink-secondary hover:text-ink-primary underline underline-offset-4 px-2 min-h-[44px] sm:min-h-[36px] transition-colors duration-150"
                    disabled={busy}
                    onClick={onPurposeReset}
                  >
                    Reset to saved
                  </button>
                )}
              </div>
              <p className="text-xs text-ink-secondary leading-relaxed">
                Optional scan samples up to 24 unprotected entries (1 API
                request). Starting a review sends unprotected titles,
                descriptions (up to 1,600 chars), creators, dates, and durations
                to OpenAI in batches of 10. No video or transcript is analyzed.
              </p>
            </div>

            {/* Right column: start run & run history */}
            <div className="space-y-3 border-t lg:border-t-0 lg:border-l border-suite-subtle pt-4 lg:pt-0 lg:pl-5">
              <p className="text-sm font-semibold text-ink-primary">
                Run AI triage
              </p>
              {!aiState?.configured && (
                <p role="status" className="text-xs text-ink-secondary">
                  Configure{" "}
                  <code className="font-mono text-ink-primary bg-suite-elevated px-1.5 py-0.5 rounded">
                    OPENAI_API_KEY
                  </code>{" "}
                  on the server to enable AI review runs.
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className={buttonPrimary}
                  disabled={
                    busy ||
                    !aiState?.configured ||
                    unfinished ||
                    purpose.trim().length < 20
                  }
                  onClick={() => start("all")}
                >
                  Review entire playlist
                </button>
                <button
                  type="button"
                  className={buttonBase}
                  disabled={
                    busy ||
                    !aiState?.configured ||
                    unfinished ||
                    !selectedIds.length ||
                    purpose.trim().length < 20
                  }
                  onClick={() => start("selected")}
                >
                  Review selected ({selectedIds.length})
                </button>
              </div>

              {aiState && aiState.runs.length > 0 && (
                <label className="block text-xs font-medium text-ink-secondary pt-1">
                  Review run history
                  <select
                    className={`${controlBase} mt-1.5 text-xs bg-suite-canvas`}
                    value={runChoice || run?.id || ""}
                    disabled={busy}
                    onChange={(e) => onRunChoiceChange(e.target.value)}
                  >
                    {aiState.runs.map((r) => (
                      <option value={r.id} key={r.id}>
                        {new Date(r.created_at).toLocaleString()} · {r.state}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              {run && (
                <details className="text-xs text-ink-secondary pt-1">
                  <summary className="cursor-pointer font-medium text-ink-primary">
                    Run stats &amp; safety notes
                  </summary>
                  <div className="mt-2 space-y-1.5 font-mono text-[11px]">
                    <p>
                      {run.model} · {run.calls} requests ·{" "}
                      {run.input_tokens.toLocaleString()} in /{" "}
                      {run.output_tokens.toLocaleString()} out tokens
                    </p>
                    <p>
                      {run.ready} awaiting · {run.approved} approved ·{" "}
                      {run.dismissed} dismissed · {run.skipped} skipped ·{" "}
                      {run.pending} pending
                    </p>
                    <p className="font-sans text-xs text-ink-secondary">
                      Protected (Keep) entries are skipped. Age alone never
                      triggers removal; YouTube is never modified here.
                    </p>
                  </div>
                </details>
              )}

              {run?.error_message && (
                <p role="alert" className="text-xs font-medium text-[#FDA4AF]">
                  {run.error_message}
                </p>
              )}
            </div>
          </div>

          {scan && (
            <div
              className="rounded-xl border border-suite-hairline bg-suite-surface p-4 space-y-3"
              aria-label="Suggested playlist criteria"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-semibold text-sm text-ink-primary">
                  Choose a direction for this playlist
                </p>
                <span className="font-mono text-xs text-ink-secondary">
                  Sampled {scan.sampled} of {scan.eligible} eligible entries
                </span>
              </div>
              <p className="text-sm text-ink-secondary">{scan.summary}</p>
              <div className="grid lg:grid-cols-3 gap-3">
                {scan.proposals.map((p) => (
                  <div
                    key={p.label}
                    className="rounded-lg border border-suite-hairline bg-suite-sidebar p-3.5 flex flex-col gap-2"
                  >
                    <h4 className="font-semibold text-sm text-ink-primary">
                      {p.label}
                    </h4>
                    <p className="text-xs text-ink-secondary">{p.reason}</p>
                    <p className="text-xs text-[#D4DAE4] grow leading-relaxed">
                      {p.purpose}
                    </p>
                    <button
                      type="button"
                      className={`${buttonBase} text-xs py-1.5`}
                      disabled={
                        busy || scan.revision !== aiState?.criteria.revision
                      }
                      onClick={() => {
                        onPurposeChange(p.purpose, scan.revision);
                        setNotice(
                          "Draft updated with suggested criteria. Edit if needed, then save or start a review.",
                        );
                      }}
                    >
                      Use these criteria
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
