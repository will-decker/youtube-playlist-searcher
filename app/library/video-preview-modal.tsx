"use client";

import { useEffect, useRef, useState } from "react";
import { aiFlags } from "@/lib/ai-review";
import { decisionLabels, type Decision } from "@/lib/library-review";
import {
  buttonBase,
  decisionStyles,
  formatDate,
  formatDuration,
  youtubeEmbedUrl,
  youtubeWatchUrl,
  type TriageItem,
} from "./library-utils";

export default function VideoPreviewModal({
  item,
  busy,
  onClose,
  onDecide,
}: {
  item: TriageItem | null;
  busy?: boolean;
  onClose: () => void;
  onDecide?: (
    item: TriageItem,
    decision: Decision,
  ) => Promise<void> | void;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const [confirmUnprotect, setConfirmUnprotect] = useState(false);

  useEffect(() => {
    setConfirmUnprotect(false);
  }, [item?.playlist_item_id]);

  useEffect(() => {
    if (!item) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
      previousFocus?.focus?.();
    };
  }, [item, onClose]);

  if (!item) return null;

  const durationLabel = formatDuration(item.duration_seconds);
  const isProtected = item.decision === "keep";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/80 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="preview-modal-title"
        className="w-full max-w-4xl max-h-[92vh] rounded-xl bg-suite-surface border border-suite-strong flex flex-col overflow-hidden"
      >
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-suite-subtle bg-suite-sidebar">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xs font-mono font-medium px-2 py-0.5 rounded-md bg-suite-canvas text-ink-primary border border-suite-hairline shrink-0">
              #{item.position + 1}
            </span>
            <span
              className={`text-xs font-medium px-2 py-0.5 rounded-md shrink-0 ${decisionStyles[item.decision].badge}`}
            >
              {decisionStyles[item.decision].label}
            </span>
            {item.availability !== "available" && (
              <span className="text-xs font-medium px-2 py-0.5 rounded-md bg-triage-warn-tint text-[#FBBF24] border border-triage-warn/45 shrink-0">
                Metadata unavailable
              </span>
            )}
          </div>
          <div className="flex items-center gap-3 shrink-0">
            {item.video_id && (
              <a
                href={youtubeWatchUrl(item.video_id)}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center min-h-[44px] sm:min-h-0 text-xs font-medium text-ink-secondary hover:text-ink-primary underline underline-offset-4 transition-colors duration-150"
              >
                Open on YouTube ↗
              </a>
            )}
            <button
              ref={closeRef}
              type="button"
              onClick={onClose}
              aria-label="Close preview"
              className={`${buttonBase} text-xs px-3 py-1`}
            >
              Close (Esc)
            </button>
          </div>
        </div>

        <div className="overflow-y-auto flex-1 grid md:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
          <div className="bg-[#0B0C0E] flex flex-col justify-center">
            <div className="aspect-video w-full bg-[#0B0C0E] relative">
              {item.video_id ? (
                <iframe
                  src={youtubeEmbedUrl(item.video_id, true)}
                  title={item.title}
                  className="w-full h-full border-0"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center text-ink-secondary p-6 text-center">
                  <p className="font-semibold text-ink-primary">
                    Video player unavailable
                  </p>
                  <p className="text-xs mt-1 text-ink-secondary">
                    No playable video ID was returned when this playlist was
                    imported.
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="p-4 sm:p-5 space-y-4 overflow-y-auto border-t md:border-t-0 md:border-l border-suite-subtle">
            <div>
              <h2
                id="preview-modal-title"
                className="font-display font-bold text-xl tracking-[-0.02em] text-ink-primary leading-snug break-words"
              >
                {item.title}
              </h2>
              <p className="text-sm text-[#D4DAE4] mt-1">
                {item.uploader || "Creator unknown"}
                {durationLabel ? ` · ${durationLabel}` : ""}
              </p>
              <p className="text-xs font-mono text-ink-secondary mt-1.5">
                Published {formatDate(item.published_at)} · Added{" "}
                {formatDate(item.added_at)}
              </p>
              {(item.duplicate_count || 0) > 1 && (
                <p className="text-xs font-medium text-[#FBBF24] bg-triage-warn-tint border border-triage-warn/45 rounded-md px-2 py-1 mt-2 inline-block">
                  {item.duplicate_count} occurrences in this playlist
                </p>
              )}
            </div>

            {item.assessment && (
              <div className="rounded-lg border border-suite-hairline bg-suite-sidebar p-3.5 space-y-2">
                <div className="flex flex-wrap gap-1.5 text-xs">
                  <span
                    className={`font-medium px-2 py-0.5 rounded-md border ${
                      item.assessment.flag === "relevant"
                        ? "bg-triage-keep-tint text-[#4ADE80] border-triage-keep/40"
                        : "bg-triage-warn-tint text-[#FBBF24] border-triage-warn/45"
                    }`}
                  >
                    {aiFlags[item.assessment.flag]}
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-suite-elevated text-ink-primary border border-suite-hairline">
                    Suggests:{" "}
                    {decisionLabels[item.assessment.suggestedDecision]}
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-suite-surface text-ink-secondary font-mono text-[11px]">
                    {item.assessment.confidence} confidence
                  </span>
                </div>
                <p className="text-sm text-[#D4DAE4] leading-relaxed">
                  {item.assessment.explanation}
                </p>
                {item.assessment.evidence.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    {item.assessment.evidence.map((ev, idx) => (
                      <blockquote
                        key={idx}
                        className="text-xs text-[#D4DAE4] border-l border-suite-strong pl-2.5 break-words"
                      >
                        <span className="font-semibold capitalize text-ink-primary">
                          {ev.field}:
                        </span>{" "}
                        “{ev.quote}”
                      </blockquote>
                    ))}
                  </div>
                )}
              </div>
            )}

            {item.description ? (
              <div className="space-y-1.5">
                <p className="font-mono text-[11px] uppercase tracking-wider text-ink-secondary">
                  Description
                </p>
                <p className="text-xs text-[#D4DAE4] whitespace-pre-wrap break-words leading-relaxed max-h-48 overflow-y-auto border-l border-suite-hairline pl-3">
                  {item.description}
                </p>
              </div>
            ) : (
              <p className="text-xs text-ink-secondary italic">
                No video description stored.
              </p>
            )}
          </div>
        </div>

        {onDecide && (
          <div className="px-4 py-3 border-t border-suite-subtle bg-suite-sidebar flex flex-wrap items-center justify-between gap-3">
            {isProtected ? (
              confirmUnprotect ? (
                <div className="flex flex-wrap items-center gap-2 w-full justify-between">
                  <span className="text-xs font-medium text-[#FBBF24]">
                    Remove Keep / protect from this entry?
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      className="inline-flex items-center justify-center min-h-[44px] sm:min-h-[34px] rounded-lg border border-triage-warn/50 bg-triage-warn-tint hover:bg-[#3A2B12] px-3 py-1.5 text-xs font-semibold text-[#FBBF24] transition-colors duration-150"
                      onClick={async () => {
                        await onDecide(item, "unreviewed");
                        setConfirmUnprotect(false);
                      }}
                    >
                      Confirm unprotect
                    </button>
                    <button
                      type="button"
                      className={buttonBase}
                      onClick={() => setConfirmUnprotect(false)}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2 w-full">
                  <span className="text-xs font-medium text-[#4ADE80]">
                    Protected (Keep). Clear protection explicitly to change.
                  </span>
                  <button
                    type="button"
                    disabled={busy}
                    className="inline-flex items-center min-h-[44px] sm:min-h-0 text-xs font-medium text-ink-secondary hover:text-ink-primary underline underline-offset-4 transition-colors duration-150"
                    onClick={() => setConfirmUnprotect(true)}
                  >
                    Unprotect entry
                  </button>
                </div>
              )
            ) : (
              <>
                <span className="text-xs text-ink-secondary">
                  Save to library (does not edit YouTube):
                </span>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    className={`${buttonBase} ${decisionStyles.keep.button}`}
                    onClick={() => onDecide(item, "keep")}
                  >
                    Keep / protect
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    className={`${buttonBase} ${decisionStyles.later.button}`}
                    onClick={() => onDecide(item, "later")}
                  >
                    Review later
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    className={`${buttonBase} ${decisionStyles.remove.button}`}
                    onClick={() => onDecide(item, "remove")}
                  >
                    Removal candidate
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
