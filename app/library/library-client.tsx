"use client";

import { useCallback, useEffect, useState } from "react";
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
const button =
  "border-2 border-black px-4 py-2 font-bold text-sm bg-white hover:bg-lime-100 disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-black";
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
    <div className="min-h-screen bg-[#ECECEC] p-4 sm:p-8 text-black">
      <div className="max-w-7xl mx-auto border-3 border-black bg-white shadow-neo min-h-[calc(100vh-4rem)]">
        <header className="border-b-3 border-black px-5 py-4 flex flex-wrap gap-4 items-center justify-between">
          <a
            href="/"
            className="font-display font-bold text-2xl uppercase tracking-tighter"
          >
            VidList<span className="text-lime-600">Pro</span>
          </a>
          <nav
            className="flex gap-5 text-sm font-bold"
            aria-label="Main navigation"
          >
            <a
              href="/library"
              aria-current="page"
              className="underline decoration-lime-500 decoration-4"
            >
              Library
            </a>
            <a href="/search" className="hover:underline">
              Public search
            </a>
          </nav>
        </header>
        <main className={selected ? "p-4 sm:p-5" : "p-5 sm:p-8"}>
          {selected && state?.user ? (
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4 pb-3 border-b border-gray-200">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display font-bold text-xl uppercase tracking-tight mr-2">
                  Your library
                </h1>
                <button
                  className={`${button} py-1.5 text-xs`}
                  disabled={busy}
                  onClick={() => discover()}
                >
                  {busy ? "Working…" : "Find my playlists"}
                </button>
                {cursor && (
                  <button
                    className={`${button} py-1.5 text-xs`}
                    disabled={busy}
                    onClick={() => discover(true)}
                  >
                    Load more playlists
                  </button>
                )}
                {state.playlists.length > 0 && (
                  <button
                    type="button"
                    className={`${button} py-1.5 text-xs`}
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
                <span className="font-bold">{state.user.name}</span>
                <span className="text-gray-600 hidden sm:inline">
                  {state.user.email}
                </span>
                <button
                  onClick={() => setConfirmDisconnect(true)}
                  className="underline"
                >
                  Disconnect &amp; delete
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-start justify-between gap-5 mb-8">
              <div>
                <h1 className="font-display font-bold text-4xl sm:text-5xl uppercase tracking-tight">
                  Your library
                </h1>
                <p className="mt-3 text-gray-600 max-w-2xl">
                  Bring your playlists into one place. Import every entry, keep
                  its order, and visually review your saved library.
                </p>
              </div>
              {state?.user && (
                <div className="text-sm sm:text-right">
                  <p className="font-bold">{state.user.name}</p>
                  <p className="text-gray-600 break-all">{state.user.email}</p>
                  <button
                    onClick={() => setConfirmDisconnect(true)}
                    className="underline mt-2"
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
              className="border-2 border-red-700 bg-red-50 p-4 mb-5 text-red-900"
            >
              {error}{" "}
              {state?.user && (
                <button
                  className="underline font-bold ml-2"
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
              className="bg-lime-100 border-2 border-black p-4 mb-5"
            >
              {notice}
            </p>
          )}
          {confirmDisconnect && (
            <section
              aria-label="Confirm disconnection"
              className="border-2 border-black p-5 mb-6 bg-gray-50"
            >
              <h2 className="font-bold text-lg">
                Delete this app’s saved library?
              </h2>
              <p className="my-3">
                This removes imported data and the account connection. Your
                playlists on YouTube stay as they are.
              </p>
              <div className="flex flex-wrap gap-3">
                <button
                  className={button}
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
                  className={button}
                  onClick={() => setConfirmDisconnect(false)}
                >
                  Keep connection
                </button>
                <a
                  className="underline self-center text-sm"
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
            <p role="status">Loading library…</p>
          ) : !state.configured ? (
            <section className="border-t-2 border-black py-10">
              <h2 className="font-display text-2xl font-bold">
                Account connection is being set up
              </h2>
              <p className="mt-3 text-gray-600">
                Your library will be available when the database and Google
                connection are ready.
              </p>
              <a
                href="/search"
                className="inline-block mt-6 underline font-bold"
              >
                Use public playlist search
              </a>
            </section>
          ) : !state.user ? (
            <section className="border-t-2 border-black py-10 max-w-2xl">
              <h2 className="font-display text-2xl font-bold">
                Connect your YouTube library
              </h2>
              <p className="mt-3 text-gray-600">
                Choose the Google account that owns your playlists. This
                connection can read your playlists; it cannot edit or delete
                them.
              </p>
              <button
                className={`${button} mt-6 bg-lime-400 shadow-neo-sm`}
                onClick={connect}
                disabled={busy}
              >
                {busy ? "Connecting…" : "Connect with Google"}
              </button>
            </section>
          ) : (
            <>
              {!selected && (
                <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                  <div className="flex flex-wrap gap-2">
                    <button
                      className={button}
                      disabled={busy}
                      onClick={() => discover()}
                    >
                      {busy ? "Working…" : "Find my playlists"}
                    </button>
                    {cursor && (
                      <button
                        className={button}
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
                <div className="border-t-2 border-black py-10">
                  <h2 className="font-bold text-xl">
                    Start with a playlist you own
                  </h2>
                  <p className="mt-2 text-gray-600">
                    Find your playlists, then choose one to import. Private
                    playlists are included when your account has access.
                  </p>
                </div>
              ) : (
                <div
                  className={
                    sidebarOpen
                      ? "grid lg:grid-cols-[260px_minmax(0,1fr)] gap-7"
                      : "block"
                  }
                >
                  {sidebarOpen && (
                    <aside
                      aria-label="Playlists"
                      className="border-2 border-black max-h-[32vh] lg:max-h-[75vh] overflow-y-auto"
                    >
                      <h2 className="font-bold p-4 border-b-2 border-black">
                        {state.playlists.length} playlists listed
                      </h2>
                      <ul>
                        {state.playlists.map((item) => (
                          <li key={item.youtube_id}>
                            <button
                              onClick={() => {
                                setSelected(item.youtube_id);
                                window.history.replaceState(
                                  null,
                                  "",
                                  `/library?playlist=${encodeURIComponent(item.youtube_id)}`,
                                );
                                setError("");
                              }}
                              aria-pressed={selected === item.youtube_id}
                              className={`text-left w-full p-4 border-b border-gray-200 hover:bg-lime-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-inset ${selected === item.youtube_id ? "bg-lime-100 border-l-4 border-l-black" : ""}`}
                            >
                              <span className="font-bold block break-words">
                                {item.title}
                              </span>
                              <span className="text-xs text-gray-600 mt-1.5 block">
                                {item.metadata_expired
                                  ? "Metadata expired · click Find my playlists"
                                  : `${item.source_item_count} on YouTube · ${item.privacy}`}
                              </span>
                              <div className="flex flex-wrap items-center gap-1.5 mt-1.5 text-xs">
                                <span>
                                  {item.active_import_id
                                    ? `${item.saved_count} saved`
                                    : "Not imported"}
                                </span>
                                {(item.saved_decision_count || 0) > 0 && (
                                  <span className="px-1.5 py-0.5 bg-lime-200 border border-black font-bold text-[11px]">
                                    {item.saved_decision_count} reviewed
                                  </span>
                                )}
                              </div>
                            </button>
                          </li>
                        ))}
                      </ul>
                    </aside>
                  )}
                  {!playlist ? (
                    <p className="py-10 text-gray-600">
                      Choose a playlist to view its saved entries.
                    </p>
                  ) : (
                    <section
                      aria-labelledby="playlist-title"
                      className="min-w-0"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 min-w-0">
                          <h2
                            id="playlist-title"
                            className="font-display font-bold text-xl sm:text-2xl break-words"
                          >
                            {playlist.title}
                          </h2>
                          <span className="text-xs text-gray-600">
                            {playlist.synced_at
                              ? `Verified · ${date(playlist.synced_at)}`
                              : "No saved snapshot yet"}
                          </span>
                        </div>
                        {(!job ||
                          ["complete", "cancelled"].includes(job.state)) && (
                          <button
                            className={`${button} bg-lime-400 py-1.5 text-xs`}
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
                            className="border-2 border-black bg-gray-50 p-4 mb-5"
                            role="status"
                          >
                            <p className="font-bold">
                              {job.state === "paused"
                                ? "Import paused"
                                : job.phase === "verify"
                                  ? "Verifying membership and order"
                                  : "Importing playlist"}
                            </p>
                            <p className="text-sm mt-1">
                              {job.phase === "verify"
                                ? job.verified_count
                                : job.imported_count}{" "}
                              of {job.expected_count} entries{" "}
                              {job.phase === "verify" ? "verified" : "imported"}
                            </p>
                            <progress
                              className="w-full mt-3 accent-lime-600"
                              max={Math.max(job.expected_count, 1)}
                              value={
                                job.phase === "verify"
                                  ? job.verified_count
                                  : job.imported_count
                              }
                              aria-label="Import progress"
                            />
                            {job.error_message && (
                              <p className="text-sm mt-2">
                                {job.error_message}
                              </p>
                            )}
                            <div className="flex gap-2 mt-3">
                              {job.state === "paused" && (
                                <button
                                  className={button}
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
                                className={button}
                                disabled={busy}
                                onClick={() => manage("cancel")}
                              >
                                Cancel import
                              </button>
                            </div>
                            <p className="text-xs text-gray-600 mt-3">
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
                        <div className="border-t-2 border-black pt-6 text-gray-600 space-y-2">
                          <p>
                            {playlist.metadata_expired
                              ? "Cached YouTube metadata expired after 30 days, while your saved decisions and criteria were preserved. Refresh playlists or re-import to restore entries."
                              : "Import this playlist to save every entry and visually review the complete snapshot."}
                          </p>
                          {(playlist.saved_decision_count || 0) > 0 && (
                            <p className="text-xs font-bold text-black">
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
    </div>
  );
}
