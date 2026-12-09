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
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/75 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="preview-modal-title"
        className="w-full max-w-4xl max-h-[92vh] bg-white border-3 border-black shadow-neo flex flex-col overflow-hidden"
      >
        <div className="flex items-center justify-between gap-3 px-4 py-3 border-b-2 border-black bg-gray-50">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xs font-mono font-bold px-2 py-0.5 bg-black text-white shrink-0">
              #{item.position + 1}
            </span>
            <span
              className={`text-xs font-bold px-2 py-0.5 shrink-0 ${decisionStyles[item.decision].badge}`}
            >
              {decisionStyles[item.decision].label}
            </span>
            {item.availability !== "available" && (
              <span className="text-xs font-bold px-2 py-0.5 bg-amber-100 text-amber-950 border border-amber-700 shrink-0">
                Metadata unavailable
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {item.video_id && (
              <a
                href={youtubeWatchUrl(item.video_id)}
                target="_blank"
                rel="noreferrer"
                className="text-xs font-bold underline hover:text-lime-700"
              >
                Open on YouTube ↗
              </a>
            )}
            <button
              ref={closeRef}
              type="button"
              onClick={onClose}
              aria-label="Close preview"
              className="border-2 border-black bg-white hover:bg-rose-100 px-2.5 py-1 text-xs font-bold"
            >
              Close (Esc)
            </button>
          </div>
        </div>

        <div className="overflow-y-auto flex-1 grid md:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
          <div className="bg-black flex flex-col justify-center">
            <div className="aspect-video w-full bg-black relative">
              {item.video_id ? (
                <iframe
                  src={youtubeEmbedUrl(item.video_id, true)}
                  title={item.title}
                  className="w-full h-full border-0"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center text-gray-300 p-6 text-center">
                  <p className="font-bold">Video player unavailable</p>
                  <p className="text-xs mt-1 text-gray-400">
                    No playable video ID was returned when this playlist was
                    imported.
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="p-4 sm:p-5 space-y-4 overflow-y-auto border-t-2 md:border-t-0 md:border-l-2 border-black">
            <div>
              <h2
                id="preview-modal-title"
                className="font-display font-bold text-xl leading-snug break-words"
              >
                {item.title}
              </h2>
              <p className="text-sm font-medium text-gray-700 mt-1">
                {item.uploader || "Creator unknown"}
                {durationLabel ? ` · ${durationLabel}` : ""}
              </p>
              <p className="text-xs text-gray-500 mt-1">
                Published {formatDate(item.published_at)} · Added{" "}
                {formatDate(item.added_at)}
              </p>
              {(item.duplicate_count || 0) > 1 && (
                <p className="text-xs font-bold text-amber-900 bg-amber-50 border border-amber-400 px-2 py-1 mt-2 inline-block">
                  {item.duplicate_count} occurrences in this playlist
                </p>
              )}
            </div>

            {item.assessment && (
              <div className="border-2 border-violet-700 bg-violet-50 p-3 space-y-2">
                <div className="flex flex-wrap gap-1.5 text-xs">
                  <span className="font-bold px-2 py-0.5 bg-violet-200 text-violet-950">
                    {aiFlags[item.assessment.flag]}
                  </span>
                  <span className="px-2 py-0.5 bg-white border border-violet-300">
                    Suggests: {decisionLabels[item.assessment.suggestedDecision]}
                  </span>
                  <span className="px-2 py-0.5 bg-white border border-violet-300">
                    {item.assessment.confidence} confidence
                  </span>
                </div>
                <p className="text-sm text-gray-900 leading-relaxed">
                  {item.assessment.explanation}
                </p>
                {item.assessment.evidence.length > 0 && (
                  <div className="space-y-1 pt-1">
                    {item.assessment.evidence.map((ev, idx) => (
                      <blockquote
                        key={idx}
                        className="text-xs text-gray-700 border-l-2 border-violet-500 pl-2 break-words"
                      >
                        <span className="font-bold capitalize">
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
              <div className="space-y-1">
                <p className="text-xs font-bold uppercase tracking-wide text-gray-500">
                  Description
                </p>
                <p className="text-xs text-gray-700 whitespace-pre-wrap break-words leading-relaxed max-h-48 overflow-y-auto border-l-2 border-gray-300 pl-3">
                  {item.description}
                </p>
              </div>
            ) : (
              <p className="text-xs text-gray-500 italic">
                No video description stored.
              </p>
            )}
          </div>
        </div>

        {onDecide && (
          <div className="px-4 py-3 border-t-2 border-black bg-gray-50 flex flex-wrap items-center justify-between gap-3">
            {isProtected ? (
              confirmUnprotect ? (
                <div className="flex flex-wrap items-center gap-2 w-full justify-between">
                  <span className="text-xs font-bold text-amber-950">
                    Remove Keep / protect from this entry?
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      className={`${buttonBase} bg-amber-100`}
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
                  <span className="text-xs font-bold text-lime-950">
                    Protected (Keep). Clear protection explicitly to change.
                  </span>
                  <button
                    type="button"
                    disabled={busy}
                    className="text-xs font-bold underline"
                    onClick={() => setConfirmUnprotect(true)}
                  >
                    Unprotect entry
                  </button>
                </div>
              )
            ) : (
              <>
                <span className="text-xs text-gray-600">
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
