import test from "node:test";
import assert from "node:assert/strict";
import { readFile, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import type { Database } from "../server/db";
import { AppError } from "../server/errors";
import {
  startImport,
  runImportStep,
  changeImport,
  cleanupStoredData,
  type ImportJob,
} from "../server/imports";
import { libraryItems, libraryState } from "../server/library";
import {
  normalizeItem,
  type Resource,
  type YouTubeClient,
} from "../server/youtube";
import { requireOrigin } from "../server/auth";

function adapter(pg: PGlite): Database {
  return {
    query: (sql, params) => pg.query(sql, params),
    transaction: (work) =>
      pg.transaction(async (transaction) => {
        const db: Database = {
          query: (sql, params) => transaction.query(sql, params),
          transaction: (nested) => nested(db),
        };
        return work(db);
      }),
  };
}
async function setup(pg: PGlite) {
  await pg.exec(`CREATE SCHEMA playlist_app;SET search_path=playlist_app,public;
    CREATE TABLE "user"(id text PRIMARY KEY);
    CREATE TABLE account(id text PRIMARY KEY,"userId" text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE);
    INSERT INTO "user" VALUES('owner'),('other');INSERT INTO account VALUES('account','owner'),('other-account','other');`);
  await pg.exec(await readFile("db/001-library.sql", "utf8"));
  await pg.exec(await readFile("db/002-review.sql", "utf8"));
  await pg.exec(await readFile("db/003-ai-review.sql", "utf8"));
  await pg.exec(await readFile("db/004-review-criteria.sql", "utf8"));
}
function fixture(count: number, playlist = "PL_fixture_playlist") {
  const items: Resource[] = Array.from({ length: count }, (_, index) => ({
    id: `member-${index}`,
    etag: `etag-${index}`,
    snippet: {
      title: `Video ${index}`,
      description: "A saved tutorial",
      channelTitle: "Playlist Owner",
      videoOwnerChannelTitle: "Uploader",
      publishedAt: "2026-10-01T00:00:00Z",
      position: index,
      resourceId: { videoId: index < 2 ? "shared-video" : `video-${index}` },
    },
    contentDetails: { videoPublishedAt: "2018-01-01T00:00:00Z" },
  }));
  let hook:
    | ((resource: string, params: Record<string, string>) => Promise<void>)
    | undefined;
  const client: YouTubeClient = {
    async get(resource, params) {
      if (hook) await hook(resource, params);
      if (resource === "channels") return { items: [{ id: "channel" }] };
      if (resource === "playlists")
        return {
          items: [
            {
              id: playlist,
              snippet: { title: "Learning", channelId: "channel" },
              contentDetails: { itemCount: items.length },
              status: { privacyStatus: "private" },
            },
          ],
        };
      if (resource === "videos")
        return {
          items: params.id
            .split(",")
            .filter((id) => id !== "video-2")
            .map((id) => ({
              id,
              snippet: {
                title: `Published ${id}`,
                channelTitle: "Actual uploader",
                publishedAt: "2018-01-01T00:00:00Z",
              },
              contentDetails: { duration: "PT10M" },
            })),
        };
      const offset = params.pageToken ? Number(params.pageToken.slice(1)) : 0;
      return {
        items: items.slice(offset, offset + 50),
        pageInfo: { totalResults: items.length },
        ...(offset + 50 < items.length
          ? { nextPageToken: `p${offset + 50}` }
          : {}),
      };
    },
  };
  return {
    playlist,
    items,
    client,
    setHook: (value: typeof hook) => {
      hook = value;
    },
  };
}
async function getJob(db: Database, id: string) {
  return (
    await db.query<ImportJob>("SELECT * FROM import_job WHERE id=$1", [id])
  ).rows[0];
}
async function finish(db: Database, id: string, client: YouTubeClient) {
  for (let index = 0; index < 100; index++) {
    const job = await getJob(db, id);
    if (["complete", "paused", "cancelled"].includes(job.state)) return job;
    await runImportStep(db, id, "owner", () => client);
  }
  throw new Error("Import did not terminate");
}

test("library imports use PostgreSQL transactions and durable snapshots", async (t) => {
  const pg = new PGlite();
  await setup(pg);
  const db = adapter(pg);
  t.after(() => pg.close());
  async function reset() {
    await pg.exec("DELETE FROM library_playlist;");
  }

  for (const count of [0, 50, 51, 1000])
    await t.test(
      `completely imports and verifies ${count} memberships`,
      async () => {
        await reset();
        const source = fixture(count);
        const job = await startImport(
          db,
          source.client,
          "owner",
          "account",
          source.playlist,
        );
        assert.equal(
          (await libraryItems(db, "owner", source.playlist, "", 1)).snapshot,
          null,
        );
        const complete = await finish(db, job.id, source.client);
        assert.equal(complete.state, "complete");
        assert.equal(complete.imported_count, count);
        assert.equal(complete.verified_count, count);
        const result = await libraryItems(db, "owner", source.playlist, "", 1);
        assert.equal(result.total, count);
        assert.equal(result.items.length, Math.min(count, 50));
        if (count > 50) {
          const page2 = await libraryItems(db, "owner", source.playlist, "", 2);
          assert.equal(page2.items[0].position, 50);
        }
        if (count > 2) {
          assert.equal(result.items[0].video_id, result.items[1].video_id);
          assert.notEqual(
            result.items[0].playlist_item_id,
            result.items[1].playlist_item_id,
          );
          assert.equal(result.items[2].availability, "metadata_unavailable");
          assert.equal(result.items[0].uploader, "Actual uploader");
          assert.equal(
            new Date(result.items[0].published_at!).getUTCFullYear(),
            2018,
          );
          assert.equal(
            new Date(result.items[0].added_at!).getUTCFullYear(),
            2026,
          );
          assert.equal(
            (
              await libraryItems(
                db,
                "owner",
                source.playlist,
                "Playlist Owner",
                1,
              )
            ).total,
            0,
          );
        }
      },
    );

  await t.test(
    "interrupted page resumes without duplicate memberships or premature publication",
    async () => {
      await reset();
      const source = fixture(51);
      const job = await startImport(
        db,
        source.client,
        "owner",
        "account",
        source.playlist,
      );
      await runImportStep(db, job.id, "owner", () => source.client);
      source.setHook(async (resource, params) => {
        if (resource === "playlistItems" && params.pageToken)
          throw new AppError("upstream", "Temporary failure", 502);
      });
      await runImportStep(db, job.id, "owner", () => source.client);
      assert.equal((await getJob(db, job.id)).state, "paused");
      assert.equal((await getJob(db, job.id)).imported_count, 50);
      assert.equal(
        (await libraryItems(db, "owner", source.playlist, "", 1)).snapshot,
        null,
      );
      source.setHook(undefined);
      await changeImport(db, "owner", job.id, "resume");
      assert.equal((await finish(db, job.id, source.client)).state, "complete");
      assert.equal(
        (await libraryItems(db, "owner", source.playlist, "", 1)).total,
        51,
      );
    },
  );

  await t.test(
    "resuming a paused import respects the two-job limit",
    async () => {
      await reset();
      const sources = ["first", "second", "third"].map((name) =>
        fixture(1, `PL_fixture_${name}`),
      );
      const first = await startImport(
        db,
        sources[0].client,
        "owner",
        "account",
        sources[0].playlist,
      );
      sources[0].setHook(async () => {
        throw new AppError("upstream", "Temporary failure", 502);
      });
      await runImportStep(db, first.id, "owner", () => sources[0].client);
      const second = await startImport(
        db,
        sources[1].client,
        "owner",
        "account",
        sources[1].playlist,
      );
      await startImport(
        db,
        sources[2].client,
        "owner",
        "account",
        sources[2].playlist,
      );
      await assert.rejects(
        changeImport(db, "owner", first.id, "resume"),
        /Finish or cancel/,
      );
      assert.equal((await getJob(db, first.id)).state, "paused");
      await changeImport(db, "owner", second.id, "cancel");
      await changeImport(db, "owner", first.id, "resume");
      assert.equal((await getJob(db, first.id)).state, "queued");
    },
  );

  await t.test(
    "verification detects membership changes without replacing the previous snapshot",
    async () => {
      await reset();
      const source = fixture(51);
      const initial = await startImport(
        db,
        source.client,
        "owner",
        "account",
        source.playlist,
      );
      await finish(db, initial.id, source.client);
      const next = await startImport(
        db,
        source.client,
        "owner",
        "account",
        source.playlist,
      );
      await runImportStep(db, next.id, "owner", () => source.client);
      await runImportStep(db, next.id, "owner", () => source.client);
      source.items[0] = {
        ...source.items[0],
        id: "replacement",
        etag: "replacement-etag",
      };
      const stopped = await finish(db, next.id, source.client);
      assert.equal(stopped.error_code, "source_changed");
      assert.equal(
        (await libraryItems(db, "owner", source.playlist, "", 1)).snapshot,
        initial.id,
      );
      await assert.rejects(
        changeImport(db, "owner", next.id, "resume"),
        /changed during import/,
      );
    },
  );

  await t.test(
    "a cancelled in-flight page cannot publish or write staged items",
    async () => {
      await reset();
      const source = fixture(2);
      const job = await startImport(
        db,
        source.client,
        "owner",
        "account",
        source.playlist,
      );
      source.setHook(async (resource) => {
        if (resource === "playlistItems")
          await changeImport(db, "owner", job.id, "cancel");
      });
      await runImportStep(db, job.id, "owner", () => source.client);
      assert.equal((await getJob(db, job.id)).state, "cancelled");
      assert.equal(
        (
          await db.query("SELECT * FROM import_item WHERE import_id=$1", [
            job.id,
          ])
        ).rows.length,
        0,
      );
    },
  );

  await t.test(
    "a second worker cannot claim a leased import and an expired lease can recover",
    async () => {
      await reset();
      const source = fixture(2);
      const job = await startImport(
        db,
        source.client,
        "owner",
        "account",
        source.playlist,
      );
      await db.query(
        "UPDATE import_job SET state='running',lease_until=now()+interval '1 minute' WHERE id=$1",
        [job.id],
      );
      let called = false;
      await runImportStep(db, job.id, "owner", () => {
        called = true;
        return source.client;
      });
      assert.equal(called, false);
      await db.query(
        "UPDATE import_job SET lease_until=now()-interval '1 second' WHERE id=$1",
        [job.id],
      );
      assert.equal((await finish(db, job.id, source.client)).state, "complete");
    },
  );

  await t.test("cross-user reads and job changes are denied", async () => {
    await reset();
    const source = fixture(2);
    const job = await startImport(
      db,
      source.client,
      "owner",
      "account",
      source.playlist,
    );
    let called = false;
    await runImportStep(db, job.id, "other", () => {
      called = true;
      return source.client;
    });
    assert.equal(called, false);
    await assert.rejects(
      changeImport(db, "other", job.id, "cancel"),
      /not found/,
    );
    await assert.rejects(
      libraryItems(db, "other", source.playlist, "", 1),
      /not found/,
    );
    assert.equal((await libraryState(db, "other")).playlists.length, 0);
  });

  await t.test("repeated page tokens stop instead of looping", async () => {
    await reset();
    const source = fixture(51);
    const original = source.client.get.bind(source.client);
    source.client.get = async (resource, params) => {
      const page = await original(resource, params);
      if (resource === "playlistItems") page.nextPageToken = "repeated";
      return page;
    };
    const job = await startImport(
      db,
      source.client,
      "owner",
      "account",
      source.playlist,
    );
    assert.equal(
      (await finish(db, job.id, source.client)).error_code,
      "source_changed",
    );
  });

  await t.test("only owned playlists can be imported", async () => {
    await reset();
    const source = fixture(1);
    const original = source.client.get.bind(source.client);
    source.client.get = (resource, params) =>
      resource === "channels"
        ? Promise.resolve({ items: [{ id: "different-channel" }] })
        : original(resource, params);
    await assert.rejects(
      startImport(db, source.client, "owner", "account", source.playlist),
      /owned/,
    );
  });

  await t.test(
    "expired snapshots are deleted even if playlist discovery was recent",
    async () => {
      await reset();
      const source = fixture(2);
      const job = await startImport(
        db,
        source.client,
        "owner",
        "account",
        source.playlist,
      );
      await finish(db, job.id, source.client);
      await db.query(
        "UPDATE import_job SET created_at=now()-interval '31 days' WHERE id=$1",
        [job.id],
      );
      await cleanupStoredData(db);
      assert.equal(
        (await libraryItems(db, "owner", source.playlist, "", 1)).snapshot,
        null,
      );
      assert.equal(
        (await db.query("SELECT * FROM import_item")).rows.length,
        0,
      );
    },
  );

  await t.test(
    "30-day cleanup deletes untouched stale playlists but scrubs metadata while preserving user decisions and criteria",
    async () => {
      await reset();
      const untouched = fixture(1, "PL_untouched_stale");
      const jobA = await startImport(
        db,
        untouched.client,
        "owner",
        "account",
        untouched.playlist,
      );
      await finish(db, jobA.id, untouched.client);

      const reviewed = fixture(2, "PL_reviewed_stale");
      const jobB = await startImport(
        db,
        reviewed.client,
        "owner",
        "account",
        reviewed.playlist,
      );
      await finish(db, jobB.id, reviewed.client);

      await db.query(
        `INSERT INTO playlist_decision(user_id,playlist_id,playlist_item_id,decision) VALUES('owner',$1,'member-0','keep')`,
        [reviewed.playlist],
      );
      await db.query(
        `UPDATE library_playlist SET review_purpose='Keep current fundamentals for this course.',purpose_revision=1 WHERE user_id='owner' AND youtube_id=$1`,
        [reviewed.playlist],
      );

      // Age both playlists and their snapshots past 30 days.
      await db.query(
        "UPDATE import_job SET created_at=now()-interval '31 days'",
      );
      await db.query(
        "UPDATE library_playlist SET discovered_at=now()-interval '31 days',synced_at=now()-interval '31 days'",
      );

      await cleanupStoredData(db);

      // Untouched stale playlist is deleted; cached snapshots/items are gone.
      assert.equal(
        (await db.query("SELECT * FROM import_job")).rows.length,
        0,
      );
      assert.equal(
        (await db.query("SELECT * FROM import_item")).rows.length,
        0,
      );
      const state = await libraryState(db, "owner");
      assert.equal(state.playlists.length, 1);
      assert.equal(state.playlists[0].youtube_id, reviewed.playlist);
      assert.equal(state.playlists[0].metadata_expired, true);
      assert.equal(state.playlists[0].channel_id, "");
      assert.equal(state.playlists[0].active_import_id, null);
      assert.equal(state.playlists[0].saved_decision_count, 1);
      assert.equal(
        state.playlists[0].review_purpose,
        "Keep current fundamentals for this course.",
      );
      assert.equal(
        (
          await db.query(
            "SELECT decision FROM playlist_decision WHERE user_id='owner' AND playlist_id=$1",
            [reviewed.playlist],
          )
        ).rows[0]?.decision,
        "keep",
      );

      // Re-importing restores YouTube metadata and reattaches saved decisions.
      const reimported = await startImport(
        db,
        reviewed.client,
        "owner",
        "account",
        reviewed.playlist,
      );
      await finish(db, reimported.id, reviewed.client);
      const restored = await libraryItems(
        db,
        "owner",
        reviewed.playlist,
        "",
        1,
      );
      assert.equal(restored.items[0].decision, "keep");
      assert.equal(restored.items[1].decision, "unreviewed");
      const refreshedState = await libraryState(db, "owner");
      assert.equal(refreshedState.playlists[0].metadata_expired, false);
      assert.equal(refreshedState.playlists[0].title, "Learning");
    },
  );
});

test("saved library survives a database close and reopen", async () => {
  const path = await mkdtemp(join(tmpdir(), "playlist-db-"));
  let pg = new PGlite(path);
  try {
    await setup(pg);
    const source = fixture(2);
    let db = adapter(pg);
    const job = await startImport(
      db,
      source.client,
      "owner",
      "account",
      source.playlist,
    );
    await finish(db, job.id, source.client);
    await pg.close();
    pg = new PGlite(path);
    await pg.exec("SET search_path=playlist_app,public");
    db = adapter(pg);
    assert.equal(
      (await libraryItems(db, "owner", source.playlist, "", 1)).total,
      2,
    );
  } finally {
    await pg.close();
    await rm(path, { recursive: true, force: true });
  }
});

test("missing uploader and publication date stay unknown", () => {
  const item = normalizeItem({
    id: "member",
    etag: "tag",
    snippet: {
      position: 0,
      channelTitle: "Playlist Owner",
      publishedAt: "2026-01-01T00:00:00Z",
    },
  });
  assert.equal(item.uploader, "");
  assert.equal(item.published_at, null);
  assert.equal(item.availability, "metadata_unavailable");
});

test("library mutations reject foreign or missing request origins", () => {
  const previous = process.env.BETTER_AUTH_URL;
  process.env.BETTER_AUTH_URL = "http://localhost:3000";
  try {
    assert.throws(
      () =>
        requireOrigin(
          new Request("http://localhost:3000/api/library/actions", {
            method: "POST",
            headers: { Origin: "https://untrusted.example" },
          }),
        ),
      /must come from/,
    );
    assert.throws(
      () =>
        requireOrigin(
          new Request("http://localhost:3000/api/library/actions", {
            method: "POST",
          }),
        ),
      /must come from/,
    );
    assert.doesNotThrow(() =>
      requireOrigin(
        new Request("http://localhost:3000/api/library/actions", {
          method: "POST",
          headers: { Origin: "http://localhost:3000" },
        }),
      ),
    );
  } finally {
    if (previous === undefined) delete process.env.BETTER_AUTH_URL;
    else process.env.BETTER_AUTH_URL = previous;
  }
});
