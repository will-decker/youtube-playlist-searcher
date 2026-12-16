"use client";

import { useCallback, useEffect, useState } from "react";
import SiteHeader from "@/components/SiteHeader";
import { buttonBase, buttonPrimary } from "./library-utils";
import ReviewWorkspace from "./review-workspace";

type Playlist = {
  youtube_id: string;
  title: string;
  privacy: string;
  source_item_count: number;
  saved_count: number;
  saved_decision_count?: number;
  metadata_expired?: boolean;
  active_import_id: string | null;
  synced_at: string | null;
};
type Job = {
  id: string;
  playlist_id: string;
  state: string;
  phase: string;
  expected_count: number;
  imported_count: number;
  verified_count: number;
  error_code: string | null;
  error_message: string | null;
};
type State = {
  configured: boolean;
  earlyAccessOnly?: boolean;
  invited?: boolean;
  user: { name: string; email: string } | null;
  hasWriteScope?: boolean;
  playlists: Playlist[];
  jobs: Job[];
};

async function read<T>(response: Response): Promise<T> {
  const data = await response.json();
  if (!response.ok)
    throw new Error(data.error || "The request could not be completed.");
  return data;
}

function action<T = Record<string, unknown>>(
  body: Record<string, unknown>,
  signal?: AbortSignal,
) {
  return fetch("/api/library/actions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
  }).then(read<T>);
}

function date(value: string | null) {
  return value
    ? new Intl.DateTimeFormat("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
        timeZone: "UTC",
      }).format(new Date(value))
    : "Unknown";
}

export default function Library() {
  const [state, setState] = useState<State | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState("");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [cursor, setCursor] = useState<string | null>(null);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);

  const refresh = useCallback(async (signal?: AbortSignal) => {
    const data = await fetch("/api/library", {
      signal,
      cache: "no-store",
    }).then(read<State>);
    if (!signal?.aborted) setState(data);
    return data;
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    refresh(controller.signal).catch((e) => {
      if (!controller.signal.aborted) setError(e.message);
    });
    if (
      new URLSearchParams(window.location.search).has("error") ||
      new URLSearchParams(window.location.search).get("connection") === "failed"
    )
      setError(
        "Google connection did not complete. Please try again and allow read-only YouTube access.",
      );
    return () => controller.abort();
  }, [refresh]);

  useEffect(() => {
    if (!state?.playlists.length || selected) return;
    const requested = new URLSearchParams(window.location.search).get(
      "playlist",
    );
    if (
      requested &&
      state.playlists.some((item) => item.youtube_id === requested)
    )
      setSelected(requested);
  }, [state?.playlists, selected]);

  const activeIds = (state?.jobs || [])
    .filter((job) => ["queued", "running"].includes(job.state))
    .map((job) => job.id)
    .sort()
    .join(",");

  useEffect(() => {
    if (!activeIds) return;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function advance() {
      try {
        for (const id of activeIds.split(","))
          await action({ action: "step", id }, controller.signal);
        await refresh(controller.signal);
      } catch (e) {
        if (!controller.signal.aborted)
          setError(
            e instanceof Error
              ? e.message
              : "Import progress could not be loaded.",
          );
      }
      if (!controller.signal.aborted) timer = setTimeout(advance, 1500);
    }
    advance();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [activeIds, refresh]);

  const playlist = state?.playlists.find(
    (item) => item.youtube_id === selected,
  );
  const snapshot = playlist?.active_import_id;
  const job = state?.jobs.find((item) => item.playlist_id === selected);

  async function perform(work: () => Promise<void>) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await work();
    } catch (e) {
      setError(e instanceof Error ? e.message : "The request failed.");
    } finally {
      setBusy(false);
    }
  }

  async function connect() {
    await perform(async () => {
      const response = await fetch("/api/auth/sign-in/social", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: "google",
          callbackURL: "/library",
          errorCallbackURL: "/library?connection=failed",
        }),
      });
      const data = await read<{ url: string }>(response);
      window.location.assign(data.url);
    });
  }

  async function discover(next = false) {
    await perform(async () => {
      const found = await action<{ nextCursor: string | null; found: number }>({
        action: "discover",
        ...(next && cursor ? { cursor } : {}),
      });
      setCursor(found.nextCursor);
      await refresh();
      setNotice(
        found.nextCursor
          ? "More playlists are available. Use Load more playlists to continue."
          : "All playlists returned by YouTube have been listed. Choose one to import.",
      );
    });
  }

  async function manage(
    actionName: "import" | "resume" | "cancel" | "restart",
  ) {
    await perform(async () => {
      if (actionName === "restart" && job)
        await action({ action: "cancel", id: job.id });
      if (actionName === "import" || actionName === "restart")
        await action({ action: "import", playlist: selected });
      else if (job) await action({ action: actionName, id: job.id });
      await refresh();
    });
  }

  return (
    <div className="min-h-screen bg-suite-canvas text-ink-primary flex flex-col">
      {/* Top Broadcast Suite Header */}
      <SiteHeader
        activePath="/library"
        maxWidth="wide"
        showWaitlistCta={!state?.user || state?.invited === false}
      />

      <main
        id="main-content"
        className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 py-5 sm:py-6"
      >
        {selected && state?.user ? (
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5 pb-4 border-b border-suite-subtle">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display font-bold text-lg tracking-[-0.02em] text-ink-primary mr-2">
                Your library
              </h1>
              <button
                type="button"
                className={`${buttonBase} text-xs px-3 py-1.5`}
                disabled={busy}
                onClick={() => discover()}
              >
                {busy ? "Working…" : "Find my playlists"}
              </button>
              {cursor && (
                <button
                  type="button"
                  className={`${buttonBase} text-xs px-3 py-1.5`}
                  disabled={busy}
                  onClick={() => discover(true)}
                >
                  Load more playlists
                </button>
              )}
              {state.playlists.length > 0 && (
                <button
                  type="button"
                  className={`${buttonBase} text-xs px-3 py-1.5`}
                  aria-expanded={sidebarOpen}
                  onClick={() => setSidebarOpen((v) => !v)}
                >
                  {sidebarOpen
                    ? "Hide playlist sidebar"
                    : `Show playlists (${state.playlists.length})`}
                </button>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span className="font-semibold text-ink-primary">
                {state.user.name}
              </span>
              <span className="text-ink-secondary hidden sm:inline">
                {state.user.email}
              </span>
              <button
                type="button"
                onClick={() => setConfirmDisconnect(true)}
                className="text-ink-secondary hover:text-ink-primary underline underline-offset-4 transition-colors duration-150 min-h-[44px] sm:min-h-0 inline-flex items-center"
              >
                Disconnect &amp; delete
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-start justify-between gap-5 mb-7 pb-6 border-b border-suite-subtle">
            <div>
              <h1 className="font-display font-bold text-3xl sm:text-4xl tracking-[-0.025em] text-ink-primary">
                Your library
              </h1>
              <p className="mt-2 text-sm sm:text-base text-ink-secondary max-w-2xl leading-relaxed">
                Bring your playlists into one place. Import every entry, keep
                its order, and visually review your saved library.
              </p>
            </div>
            {state?.user && (
              <div className="text-sm sm:text-right">
                <p className="font-semibold text-ink-primary">
                  {state.user.name}
                </p>
                <p className="text-ink-secondary break-all text-xs mt-0.5">
                  {state.user.email}
                </p>
                <button
                  type="button"
                  onClick={() => setConfirmDisconnect(true)}
                  className="text-xs text-ink-secondary hover:text-ink-primary underline underline-offset-4 mt-2 min-h-[44px] sm:min-h-0 inline-flex items-center transition-colors duration-150"
                >
                  Disconnect and delete saved data
                </button>
              </div>
            )}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="rounded-xl border border-triage-remove/45 bg-triage-remove-tint p-4 mb-5 text-sm text-[#FDA4AF] flex flex-wrap items-center justify-between gap-3"
          >
            <span>{error}</span>
            {state?.user && (
              <button
                type="button"
                className="inline-flex items-center min-h-[44px] sm:min-h-0 underline underline-offset-4 font-semibold text-ink-primary hover:text-white"
                onClick={connect}
                disabled={busy}
              >
                Reconnect Google
              </button>
            )}
          </div>
        )}

        {notice && (
          <p
            role="status"
            className="rounded-xl border border-triage-keep/40 bg-triage-keep-tint p-4 mb-5 text-sm text-[#4ADE80]"
          >
            {notice}
          </p>
        )}

        {confirmDisconnect && (
          <section
            aria-label="Confirm disconnection"
            className="rounded-xl border border-triage-remove/45 bg-suite-surface p-5 mb-6 space-y-3"
          >
            <h2 className="font-display font-bold text-lg text-ink-primary">
              Delete this app’s saved library?
            </h2>
            <p className="text-sm text-ink-secondary">
              This removes imported data and the account connection. Your
              playlists on YouTube stay as they are.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                className="inline-flex items-center justify-center min-h-[44px] sm:min-h-[36px] rounded-lg border border-triage-remove/60 bg-triage-remove-tint hover:bg-[#3F1923] px-4 py-2 text-sm font-semibold text-[#FDA4AF] transition-colors duration-150 disabled:opacity-40"
                disabled={busy}
                onClick={() =>
                  perform(async () => {
                    const result = await action<{ revoked: boolean }>({
                      action: "disconnect",
                    });
                    setConfirmDisconnect(false);
                    setSelected("");
                    setCursor(null);
                    await refresh();
                    setNotice(
                      result.revoked
                        ? "Saved library deleted and Google access revoked."
                        : "Saved library deleted. Google could not confirm revocation; remove the connection in your Google account permissions.",
                    );
                  })
                }
              >
                Disconnect and delete
              </button>
              <button
                type="button"
                className={buttonBase}
                onClick={() => setConfirmDisconnect(false)}
              >
                Keep connection
              </button>
              <a
                className="inline-flex items-center min-h-[44px] sm:min-h-0 text-sm text-ink-secondary hover:text-ink-primary underline underline-offset-4 transition-colors duration-150"
                href="https://myaccount.google.com/permissions"
                target="_blank"
                rel="noreferrer"
              >
                Google account permissions
              </a>
            </div>
          </section>
        )}

        {!state ? (
          <div className="rounded-xl border border-suite-hairline bg-suite-surface p-8 text-center">
            <p role="status" className="text-sm text-ink-secondary">
              Loading library…
            </p>
          </div>
        ) : !state.configured ? (
          <section className="rounded-xl border border-suite-hairline bg-suite-surface p-6 sm:p-8 max-w-2xl">
            <h2 className="font-display text-2xl font-bold tracking-[-0.02em] text-ink-primary">
              Account connection is being set up
            </h2>
            <p className="mt-3 text-sm text-ink-secondary leading-relaxed">
              Your library will be available when the database and Google
              connection are ready.
            </p>
            <a
              href="/search"
              className={`${buttonPrimary} mt-6 inline-flex`}
            >
              Use public playlist search
            </a>
          </section>
        ) : !state.user ? (
          state.earlyAccessOnly ? (
            <section className="rounded-xl border border-suite-hairline bg-suite-surface overflow-hidden max-w-2xl">
              <div className="p-6 sm:p-8 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-[-0.02em] text-ink-primary">
                    Private Library is in Early Access.
                  </h1>
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-suite-hairline bg-suite-sidebar px-2.5 py-1 font-mono text-[11px] uppercase tracking-[0.08em] text-[#FF784F]">
                    <span
                      className="w-1.5 h-1.5 rounded-full bg-signal"
                      aria-hidden="true"
                    />
                    Invite-Only Beta
                  </span>
                </div>
                <p className="text-sm sm:text-base text-ink-secondary leading-relaxed">
                  Private playlist snapshots, Focus Triage, AI criteria review,
                  and verified private playlist copying are currently open to
                  invited testers while Google OAuth verification and YouTube
                  API quota expand.
                </p>
                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <a href="/#waitlist" className={buttonPrimary}>
                    Join Early Access
                  </a>
                  <a href="/search" className={buttonBase}>
                    Try Free Public Search
                  </a>
                </div>
              </div>

              <div className="px-6 sm:px-8 py-4 border-t border-suite-subtle bg-suite-sidebar flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-ink-secondary">
                  Already received a beta invite?
                </p>
                <button
                  type="button"
                  onClick={connect}
                  disabled={busy}
                  className="inline-flex items-center justify-center min-h-[44px] sm:min-h-[36px] px-3.5 py-1.5 rounded-lg border border-suite-hairline bg-suite-surface hover:bg-suite-raised text-xs font-semibold text-ink-primary transition-colors duration-150 disabled:opacity-40"
                >
                  {busy ? "Connecting…" : "Sign in with Google"}
                </button>
              </div>
            </section>
          ) : (
            <section className="rounded-xl border border-suite-hairline bg-suite-surface p-6 sm:p-8 max-w-2xl">
              <h2 className="font-display text-2xl font-bold tracking-[-0.02em] text-ink-primary">
                Connect your YouTube library
              </h2>
              <p className="mt-3 text-sm text-ink-secondary leading-relaxed">
                Choose the Google account that owns your playlists. This
                connection can read your playlists; it cannot edit or delete them.
              </p>
              <button
                type="button"
                className={`${buttonPrimary} mt-6`}
                onClick={connect}
                disabled={busy}
              >
                {busy ? "Connecting…" : "Connect with Google"}
              </button>
            </section>
          )
        ) : state.invited === false ? (
          <section className="rounded-xl border border-suite-hairline bg-suite-surface overflow-hidden max-w-2xl">
            <div className="p-6 sm:p-8 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-[-0.02em] text-ink-primary">
                  Your account isn&apos;t on the active beta list yet.
                </h1>
                <span className="inline-flex items-center gap-1.5 rounded-md border border-triage-warn/40 bg-triage-warn-tint px-2.5 py-1 font-mono text-[11px] uppercase tracking-[0.08em] text-[#FCD34D]">
                  Invite Required
                </span>
              </div>
              <p className="text-sm sm:text-base text-ink-secondary leading-relaxed">
                Signed in as{" "}
                <span className="font-mono text-ink-primary">
                  {state.user.email}
                </span>
                . Join Early Access with this email to get notified as new
                private library spots open—or use our free public playlist
                search and tools right now.
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <a href="/#waitlist" className={buttonPrimary}>
                  Join Early Access
                </a>
                <a href="/search" className={buttonBase}>
                  Try Free Public Search
                </a>
              </div>
            </div>
            <div className="px-6 sm:px-8 py-4 border-t border-suite-subtle bg-suite-sidebar flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-ink-secondary">
                Remove your Google session and account record from this app:
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  perform(async () => {
                    await action({ action: "disconnect" });
                    await refresh();
                    setNotice("Signed out and removed your account connection.");
                  })
                }
                className="inline-flex items-center justify-center min-h-[44px] sm:min-h-[36px] px-3.5 py-1.5 rounded-lg border border-triage-remove/50 bg-triage-remove-tint hover:bg-[#3F1923] text-xs font-semibold text-[#FDA4AF] transition-colors duration-150 disabled:opacity-40"
              >
                Disconnect &amp; delete account
              </button>
            </div>
          </section>
        ) : (
          <>
            {!selected && (
              <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className={buttonPrimary}
                    disabled={busy}
                    onClick={() => discover()}
                  >
                    {busy ? "Working…" : "Find my playlists"}
                  </button>
                  {cursor && (
                    <button
                      type="button"
                      className={buttonBase}
                      disabled={busy}
                      onClick={() => discover(true)}
                    >
                      Load more playlists
                    </button>
                  )}
                </div>
              </div>
            )}

            {!state.playlists.length ? (
              <div className="rounded-xl border border-suite-hairline bg-suite-surface p-6 sm:p-8 max-w-2xl">
                <h2 className="font-display font-bold text-xl text-ink-primary">
                  Start with a playlist you own
                </h2>
                <p className="mt-2 text-sm text-ink-secondary leading-relaxed">
                  Find your playlists, then choose one to import. Private
                  playlists are included when your account has access.
                </p>
              </div>
            ) : (
              <div
                className={
                  sidebarOpen
                    ? "grid lg:grid-cols-[264px_minmax(0,1fr)] gap-6 items-start"
                    : "block"
                }
              >
                {sidebarOpen && (
                  <aside
                    aria-label="Playlists"
                    className="rounded-xl border border-suite-hairline bg-suite-sidebar overflow-hidden max-h-[34vh] lg:max-h-[calc(100vh-11rem)] lg:sticky lg:top-6 flex flex-col"
                  >
                    <h2 className="font-mono text-xs font-medium uppercase tracking-wider text-ink-secondary px-4 py-3 border-b border-suite-subtle shrink-0">
                      {state.playlists.length} playlists listed
                    </h2>
                    <ul className="overflow-y-auto divide-y divide-suite-subtle">
                      {state.playlists.map((item) => {
                        const isActive = selected === item.youtube_id;
                        return (
                          <li key={item.youtube_id}>
                            <button
                              type="button"
                              onClick={() => {
                                setSelected(item.youtube_id);
                                window.history.replaceState(
                                  null,
                                  "",
                                  `/library?playlist=${encodeURIComponent(item.youtube_id)}`,
                                );
                                setError("");
                              }}
                              aria-pressed={isActive}
                              className={`text-left w-full px-4 py-3.5 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-signal ${
                                isActive
                                  ? "bg-suite-elevated"
                                  : "hover:bg-suite-surface"
                              }`}
                            >
                              <span className="flex items-start gap-2.5">
                                <span
                                  className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${
                                    isActive ? "bg-signal" : "bg-suite-strong"
                                  }`}
                                  aria-hidden="true"
                                />
                                <span className="min-w-0 flex-1">
                                  <span
                                    className={`font-semibold text-sm block break-words leading-snug ${
                                      isActive
                                        ? "text-ink-primary"
                                        : "text-[#D4DAE4]"
                                    }`}
                                  >
                                    {item.title}
                                  </span>
                                  <span className="text-xs text-ink-secondary mt-1 block">
                                    {item.metadata_expired
                                      ? "Metadata expired · click Find my playlists"
                                      : `${item.source_item_count} on YouTube · ${item.privacy}`}
                                  </span>
                                  <span className="flex flex-wrap items-center gap-1.5 mt-1.5 text-xs">
                                    <span className="font-mono text-[11px] text-ink-secondary">
                                      {item.active_import_id
                                        ? `${item.saved_count} saved`
                                        : "Not imported"}
                                    </span>
                                    {(item.saved_decision_count || 0) > 0 && (
                                      <span className="px-1.5 py-0.5 rounded-md bg-triage-keep-tint text-[#4ADE80] border border-triage-keep/35 font-mono text-[11px] font-medium">
                                        {item.saved_decision_count} reviewed
                                      </span>
                                    )}
                                  </span>
                                </span>
                              </span>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </aside>
                )}

                {!playlist ? (
                  <div className="rounded-xl border border-suite-hairline bg-suite-surface p-8 text-center">
                    <p className="text-sm text-ink-secondary">
                      Choose a playlist to view its saved entries.
                    </p>
                  </div>
                ) : (
                  <section
                    aria-labelledby="playlist-title"
                    className="min-w-0"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 min-w-0">
                        <h2
                          id="playlist-title"
                          className="font-display font-bold text-2xl sm:text-3xl tracking-[-0.02em] text-ink-primary break-words"
                        >
                          {playlist.title}
                        </h2>
                        <span className="font-mono text-xs text-ink-secondary">
                          {playlist.synced_at
                            ? `Verified · ${date(playlist.synced_at)}`
                            : "No saved snapshot yet"}
                        </span>
                      </div>
                      {(!job ||
                        ["complete", "cancelled"].includes(job.state)) && (
                        <button
                          type="button"
                          className={
                            playlist.active_import_id
                              ? `${buttonBase} text-xs px-3 py-1.5`
                              : `${buttonPrimary} text-xs px-3.5 py-1.5`
                          }
                          disabled={busy}
                          onClick={() => manage("import")}
                        >
                          {playlist.active_import_id
                            ? "Refresh import"
                            : "Import complete playlist"}
                        </button>
                      )}
                    </div>

                    {job &&
                      ["queued", "running", "paused"].includes(job.state) && (
                        <div
                          className="rounded-xl border border-suite-hairline bg-suite-surface p-4 mb-5 space-y-2.5"
                          role="status"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="font-semibold text-sm text-ink-primary">
                              {job.state === "paused"
                                ? "Import paused"
                                : job.phase === "verify"
                                  ? "Verifying membership and order"
                                  : "Importing playlist"}
                            </p>
                            <p className="font-mono text-xs text-ink-secondary tabular-nums">
                              {job.phase === "verify"
                                ? job.verified_count
                                : job.imported_count}{" "}
                              of {job.expected_count} entries{" "}
                              {job.phase === "verify" ? "verified" : "imported"}
                            </p>
                          </div>
                          <progress
                            className="w-full h-2"
                            max={Math.max(job.expected_count, 1)}
                            value={
                              job.phase === "verify"
                                ? job.verified_count
                                : job.imported_count
                            }
                            aria-label="Import progress"
                          />
                          {job.error_message && (
                            <p className="text-sm text-[#FBBF24]">
                              {job.error_message}
                            </p>
                          )}
                          <div className="flex flex-wrap gap-2 pt-1">
                            {job.state === "paused" && (
                              <button
                                type="button"
                                className={buttonPrimary}
                                disabled={busy}
                                onClick={() =>
                                  manage(
                                    job.error_code === "source_changed"
                                      ? "restart"
                                      : "resume",
                                  )
                                }
                              >
                                {job.error_code === "source_changed"
                                  ? "Restart import"
                                  : "Resume"}
                              </button>
                            )}
                            <button
                              type="button"
                              className={buttonBase}
                              disabled={busy}
                              onClick={() => manage("cancel")}
                            >
                              Cancel import
                            </button>
                          </div>
                          <p className="text-xs text-ink-secondary">
                            Progress is saved. A refreshed snapshot appears
                            after verification completes.
                          </p>
                        </div>
                      )}

                    {snapshot ? (
                      <ReviewWorkspace
                        key={`${selected}:${snapshot}`}
                        playlist={selected}
                        playlistTitle={playlist.title}
                        snapshot={snapshot}
                        hasWriteScope={!!state.hasWriteScope}
                        onLibraryRefresh={async () => {
                          await refresh();
                        }}
                      />
                    ) : (
                      <div className="rounded-xl border border-suite-hairline bg-suite-surface p-6 text-sm text-ink-secondary space-y-2.5">
                        <p className="leading-relaxed">
                          {playlist.metadata_expired
                            ? "Cached YouTube metadata expired after 30 days, while your saved decisions and criteria were preserved. Refresh playlists or re-import to restore entries."
                            : "Import this playlist to save every entry and visually review the complete snapshot."}
                        </p>
                        {(playlist.saved_decision_count || 0) > 0 && (
                          <p className="text-xs font-semibold text-ink-primary">
                            {playlist.saved_decision_count} saved{" "}
                            {playlist.saved_decision_count === 1
                              ? "decision"
                              : "decisions"}{" "}
                            will reattach automatically when you re-import.
                          </p>
                        )}
                      </div>
                    )}
                  </section>
                )}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
