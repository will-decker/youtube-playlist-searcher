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
    <div className="min-h-screen bg-[#111214] text-[#F5F7FA] flex flex-col">
      {/* Top Broadcast Suite Header */}
      <SiteHeader
        activePath="/library"
        maxWidth="wide"
        showWaitlistCta={!state?.user || state?.invited === false}
      />

      <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 py-5 sm:py-6">
        {selected && state?.user ? (
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5 pb-4 border-b border-[#22262E]">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display font-bold text-lg tracking-[-0.02em] text-[#F5F7FA] mr-2">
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
              <span className="font-semibold text-[#F5F7FA]">
                {state.user.name}
              </span>
              <span className="text-[#9AA3B2] hidden sm:inline">
                {state.user.email}
              </span>
              <button
                type="button"
                onClick={() => setConfirmDisconnect(true)}
                className="text-[#9AA3B2] hover:text-[#F5F7FA] underline underline-offset-4 transition-colors duration-150 min-h-[44px] sm:min-h-0 inline-flex items-center"
              >
                Disconnect &amp; delete
              </button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-start justify-between gap-5 mb-7 pb-6 border-b border-[#22262E]">
            <div>
              <h1 className="font-display font-bold text-3xl sm:text-4xl tracking-[-0.025em] text-[#F5F7FA]">
                Your library
              </h1>
              <p className="mt-2 text-sm sm:text-base text-[#9AA3B2] max-w-2xl leading-relaxed">
                Bring your playlists into one place. Import every entry, keep
                its order, and visually review your saved library.
              </p>
            </div>
            {state?.user && (
              <div className="text-sm sm:text-right">
                <p className="font-semibold text-[#F5F7FA]">
                  {state.user.name}
                </p>
                <p className="text-[#9AA3B2] break-all text-xs mt-0.5">
                  {state.user.email}
                </p>
                <button
                  type="button"
                  onClick={() => setConfirmDisconnect(true)}
                  className="text-xs text-[#9AA3B2] hover:text-[#F5F7FA] underline underline-offset-4 mt-2 min-h-[44px] sm:min-h-0 inline-flex items-center transition-colors duration-150"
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
            className="rounded-xl border border-[#F43F5E]/45 bg-[#2E131A] p-4 mb-5 text-sm text-[#FDA4AF] flex flex-wrap items-center justify-between gap-3"
          >
            <span>{error}</span>
            {state?.user && (
              <button
                type="button"
                className="underline underline-offset-4 font-semibold text-[#F5F7FA] hover:text-white"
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
            className="rounded-xl border border-[#22C55E]/40 bg-[#0F291E] p-4 mb-5 text-sm text-[#4ADE80]"
          >
            {notice}
          </p>
        )}

        {confirmDisconnect && (
          <section
            aria-label="Confirm disconnection"
            className="rounded-xl border border-[#F43F5E]/45 bg-[#191B1F] p-5 mb-6 space-y-3"
          >
            <h2 className="font-display font-bold text-lg text-[#F5F7FA]">
              Delete this app’s saved library?
            </h2>
            <p className="text-sm text-[#9AA3B2]">
              This removes imported data and the account connection. Your
              playlists on YouTube stay as they are.
            </p>
            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                className="inline-flex items-center justify-center min-h-[44px] sm:min-h-[36px] rounded-lg border border-[#F43F5E]/60 bg-[#2E131A] hover:bg-[#3F1923] px-4 py-2 text-sm font-semibold text-[#FDA4AF] transition-colors duration-150 disabled:opacity-40"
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
                className="text-sm text-[#9AA3B2] hover:text-[#F5F7FA] underline underline-offset-4 transition-colors duration-150"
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
          <div className="rounded-xl border border-[#2A2E37] bg-[#191B1F] p-8 text-center">
            <p role="status" className="text-sm text-[#9AA3B2]">
              Loading library…
            </p>
          </div>
        ) : !state.configured ? (
          <section className="rounded-xl border border-[#2A2E37] bg-[#191B1F] p-6 sm:p-8 max-w-2xl">
            <h2 className="font-display text-2xl font-bold tracking-[-0.02em] text-[#F5F7FA]">
              Account connection is being set up
            </h2>
            <p className="mt-3 text-sm text-[#9AA3B2] leading-relaxed">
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
            <section className="rounded-xl border border-[#2A2E37] bg-[#191B1F] overflow-hidden max-w-2xl">
              <div className="p-6 sm:p-8 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-[-0.02em] text-[#F5F7FA]">
                    Private Library is in Early Access.
                  </h1>
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-[#2A2E37] bg-[#16181D] px-2.5 py-1 font-mono text-[11px] uppercase tracking-[0.08em] text-[#FF784F]">
                    <span
                      className="w-1.5 h-1.5 rounded-full bg-[#FF4F1F]"
                      aria-hidden="true"
                    />
                    Invite-Only Beta
                  </span>
                </div>
                <p className="text-sm sm:text-base text-[#9AA3B2] leading-relaxed">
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

              <div className="px-6 sm:px-8 py-4 border-t border-[#22262E] bg-[#16181D] flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-[#9AA3B2]">
                  Already received a beta invite?
                </p>
                <button
                  type="button"
                  onClick={connect}
                  disabled={busy}
                  className="inline-flex items-center justify-center min-h-[44px] sm:min-h-[36px] px-3.5 py-1.5 rounded-lg border border-[#2A2E37] bg-[#191B1F] hover:bg-[#232730] text-xs font-semibold text-[#F5F7FA] transition-colors duration-150 disabled:opacity-40"
                >
                  {busy ? "Connecting…" : "Sign in with Google"}
                </button>
              </div>
            </section>
          ) : (
            <section className="rounded-xl border border-[#2A2E37] bg-[#191B1F] p-6 sm:p-8 max-w-2xl">
              <h2 className="font-display text-2xl font-bold tracking-[-0.02em] text-[#F5F7FA]">
                Connect your YouTube library
              </h2>
              <p className="mt-3 text-sm text-[#9AA3B2] leading-relaxed">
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
          <section className="rounded-xl border border-[#2A2E37] bg-[#191B1F] overflow-hidden max-w-2xl">
            <div className="p-6 sm:p-8 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-[-0.02em] text-[#F5F7FA]">
                  Your account isn&apos;t on the active beta list yet.
                </h1>
                <span className="inline-flex items-center gap-1.5 rounded-md border border-[#F59E0B]/40 bg-[#2B200E] px-2.5 py-1 font-mono text-[11px] uppercase tracking-[0.08em] text-[#FCD34D]">
                  Invite Required
                </span>
              </div>
              <p className="text-sm sm:text-base text-[#9AA3B2] leading-relaxed">
                Signed in as{" "}
                <span className="font-mono text-[#F5F7FA]">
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
            <div className="px-6 sm:px-8 py-4 border-t border-[#22262E] bg-[#16181D] flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-[#9AA3B2]">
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
                className="inline-flex items-center justify-center min-h-[44px] sm:min-h-[36px] px-3.5 py-1.5 rounded-lg border border-[#F43F5E]/50 bg-[#2E131A] hover:bg-[#3F1923] text-xs font-semibold text-[#FDA4AF] transition-colors duration-150 disabled:opacity-40"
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
              <div className="rounded-xl border border-[#2A2E37] bg-[#191B1F] p-6 sm:p-8 max-w-2xl">
                <h2 className="font-display font-bold text-xl text-[#F5F7FA]">
                  Start with a playlist you own
                </h2>
                <p className="mt-2 text-sm text-[#9AA3B2] leading-relaxed">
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
                    className="rounded-xl border border-[#2A2E37] bg-[#16181D] overflow-hidden max-h-[34vh] lg:max-h-[calc(100vh-11rem)] lg:sticky lg:top-6 flex flex-col"
                  >
                    <h2 className="font-mono text-xs font-medium uppercase tracking-wider text-[#9AA3B2] px-4 py-3 border-b border-[#22262E] shrink-0">
                      {state.playlists.length} playlists listed
                    </h2>
                    <ul className="overflow-y-auto divide-y divide-[#22262E]">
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
                              className={`text-left w-full px-4 py-3.5 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#FF4F1F] ${
                                isActive
                                  ? "bg-[#1D2027]"
                                  : "hover:bg-[#191B1F]"
                              }`}
                            >
                              <span className="flex items-start gap-2.5">
                                <span
                                  className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${
                                    isActive ? "bg-[#FF4F1F]" : "bg-[#3A404D]"
                                  }`}
                                  aria-hidden="true"
                                />
                                <span className="min-w-0 flex-1">
                                  <span
                                    className={`font-semibold text-sm block break-words leading-snug ${
                                      isActive
                                        ? "text-[#F5F7FA]"
                                        : "text-[#D4DAE4]"
                                    }`}
                                  >
                                    {item.title}
                                  </span>
                                  <span className="text-xs text-[#9AA3B2] mt-1 block">
                                    {item.metadata_expired
                                      ? "Metadata expired · click Find my playlists"
                                      : `${item.source_item_count} on YouTube · ${item.privacy}`}
                                  </span>
                                  <span className="flex flex-wrap items-center gap-1.5 mt-1.5 text-xs">
                                    <span className="font-mono text-[11px] text-[#9AA3B2]">
                                      {item.active_import_id
                                        ? `${item.saved_count} saved`
                                        : "Not imported"}
                                    </span>
                                    {(item.saved_decision_count || 0) > 0 && (
                                      <span className="px-1.5 py-0.5 rounded-md bg-[#0F291E] text-[#4ADE80] border border-[#22C55E]/35 font-mono text-[11px] font-medium">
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
                  <div className="rounded-xl border border-[#2A2E37] bg-[#191B1F] p-8 text-center">
                    <p className="text-sm text-[#9AA3B2]">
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
                          className="font-display font-bold text-2xl sm:text-3xl tracking-[-0.02em] text-[#F5F7FA] break-words"
                        >
                          {playlist.title}
                        </h2>
                        <span className="font-mono text-xs text-[#9AA3B2]">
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
                          className="rounded-xl border border-[#2A2E37] bg-[#191B1F] p-4 mb-5 space-y-2.5"
                          role="status"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="font-semibold text-sm text-[#F5F7FA]">
                              {job.state === "paused"
                                ? "Import paused"
                                : job.phase === "verify"
                                  ? "Verifying membership and order"
                                  : "Importing playlist"}
                            </p>
                            <p className="font-mono text-xs text-[#9AA3B2] tabular-nums">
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
                          <p className="text-xs text-[#9AA3B2]">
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
                      <div className="rounded-xl border border-[#2A2E37] bg-[#191B1F] p-6 text-sm text-[#9AA3B2] space-y-2.5">
                        <p className="leading-relaxed">
                          {playlist.metadata_expired
                            ? "Cached YouTube metadata expired after 30 days, while your saved decisions and criteria were preserved. Refresh playlists or re-import to restore entries."
                            : "Import this playlist to save every entry and visually review the complete snapshot."}
                        </p>
                        {(playlist.saved_decision_count || 0) > 0 && (
                          <p className="text-xs font-semibold text-[#F5F7FA]">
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
