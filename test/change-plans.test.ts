import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import type { Database } from "../server/db";
import { AppError } from "../server/errors";
import {
  approveChangePlan,
  changePlanAction,
  changePlanState,
  createCopyDraft,
  runChangePlanStep,
} from "../server/change-plans";
import { YOUTUBE_READ_SCOPE, YOUTUBE_WRITE_SCOPE } from "../server/auth";
import { reserveWriteQuota, type Resource, type YouTubeClient } from "../server/youtube";

function adapter(pg: PGlite): Database {
  return {
    query: (sql, params) => pg.query(sql, params),
    transaction: (work) =>
      pg.transaction(async (tx) => {
        const db: Database = {
          query: (sql, params) => tx.query(sql, params),
          transaction: (nested) => nested(db),
        };
        return work(db);
      }),
  };
}

async function setup(pg: PGlite) {
  await pg.exec(`CREATE SCHEMA playlist_app; SET search_path=playlist_app,public;
    CREATE TABLE "user"(id text PRIMARY KEY);
    CREATE TABLE account(id text PRIMARY KEY,"userId" text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE,"providerId" text NOT NULL,scope text,"createdAt" timestamptz NOT NULL DEFAULT now());
    INSERT INTO "user" VALUES('owner'),('other');
    INSERT INTO account(id,"userId","providerId",scope) VALUES
      ('acct-owner','owner','google','${YOUTUBE_READ_SCOPE} ${YOUTUBE_WRITE_SCOPE}'),
      ('acct-other','other','google','${YOUTUBE_READ_SCOPE}');`);
  for (const name of [
    "001-library",
    "002-review",
    "003-ai-review",
    "004-review-criteria",
    "005-change-plans",
  ]) {
    await pg.exec(await readFile(`db/${name}.sql`, "utf8"));
  }
}

type MockYouTubeOptions = {
  failInsertVideoIds?: Record<string, AppError>;
  timeoutInsertOnce?: { videoId: string; actuallyInserted: boolean };
  quotaAfterInserts?: number;
};

function mockYouTube(options: MockYouTubeOptions = {}) {
  let createdPlaylist: { id: string; title: string; privacy: string } | null =
    null;
  const destItems: Array<{ id: string; videoId: string }> = [];
  let postPlaylistCalls = 0;
  let postItemCalls = 0;
  let timedOutOnce = false;
  let quotaStopped = false;

  const client: YouTubeClient = {
    async get(resource, params) {
      assert.equal(resource, "playlistItems");
      assert.equal(params.playlistId, createdPlaylist?.id);
      const start = Number(params.pageToken || 0);
      const slice = destItems.slice(start, start + 2);
      const next = start + 2 < destItems.length ? String(start + 2) : undefined;
      return {
        items: slice.map((item) => ({
          id: item.id,
          snippet: { resourceId: { videoId: item.videoId } },
          contentDetails: { videoId: item.videoId },
        })),
        nextPageToken: next,
      };
    },
    async post(resource, _params, body) {
      if (resource === "playlists") {
        postPlaylistCalls++;
        const snippet = body.snippet as { title: string };
        const status = body.status as { privacyStatus: string };
        createdPlaylist = {
          id: `PL_dest_${postPlaylistCalls}`,
          title: snippet.title,
          privacy: status.privacyStatus,
        };
        return {
          id: createdPlaylist.id,
          etag: "dest-etag",
        } as Resource;
      }
      postItemCalls++;
      const snippet = body.snippet as {
        playlistId: string;
        resourceId: { videoId: string };
      };
      const videoId = snippet.resourceId.videoId;
      if (
        options.quotaAfterInserts !== undefined &&
        !quotaStopped &&
        destItems.length >= options.quotaAfterInserts
      ) {
        quotaStopped = true;
        throw new AppError("quota", "Daily write quota reached.", 429);
      }
      if (
        options.timeoutInsertOnce &&
        !timedOutOnce &&
        options.timeoutInsertOnce.videoId === videoId
      ) {
        timedOutOnce = true;
        if (options.timeoutInsertOnce.actuallyInserted) {
          destItems.push({
            id: `dest-item-${destItems.length + 1}`,
            videoId,
          });
        }
        throw new AppError(
          "uncertain",
          "Timed out waiting for YouTube.",
          504,
        );
      }
      if (options.failInsertVideoIds?.[videoId]) {
        throw options.failInsertVideoIds[videoId];
      }
      const id = `dest-item-${destItems.length + 1}`;
      destItems.push({ id, videoId });
      return { id } as Resource;
    },
  };

  return {
    client,
    get createdPlaylist() {
      return createdPlaylist;
    },
    get destItems() {
      return destItems;
    },
    get postPlaylistCalls() {
      return postPlaylistCalls;
    },
    get postItemCalls() {
      return postItemCalls;
    },
  };
}

test("reviewed change plans copy playlists safely with reconciliation, quota pauses, and verification", async (t) => {
  const pg = new PGlite();
  const db = adapter(pg);
  t.after(() => pg.close());
  await setup(pg);

  const playlist = "PL_source_framer";
  const snapshot = randomUUID();

  async function seed() {
    await pg.exec(
      "DELETE FROM change_plan; DELETE FROM playlist_decision; DELETE FROM import_job; DELETE FROM library_playlist; DELETE FROM api_budget;",
    );
    await db.query(
      `INSERT INTO library_playlist(user_id,youtube_id,channel_id,title,privacy,source_item_count,active_import_id,synced_at)
       VALUES('owner',$1,'chan-1','Framer Tutorials','private',6,$2,now())`,
      [playlist, snapshot],
    );
    await db.query(
      `INSERT INTO import_job(id,user_id,playlist_id,account_id,state,expected_count,imported_count)
       VALUES($1,'owner',$2,'acct-owner','complete',6,6)`,
      [snapshot, playlist],
    );
    const entries: Array<[string, string | null, number, string, string]> = [
      ["m-0", "vid-a", 0, "Typography fundamentals", "keep"],
      ["m-1", "vid-b", 1, "Responsive grids", "keep"],
      ["m-2", "vid-a", 2, "Typography fundamentals (intentional dup)", "keep"],
      ["m-3", null, 3, "Unavailable video without ID", "keep"],
      ["m-4", "vid-c", 4, "Maybe watch later", "later"],
      ["m-5", "vid-d", 5, "Pasta recipe", "remove"],
    ];
    for (const [id, vid, pos, title, dec] of entries) {
      await db.query(
        `INSERT INTO import_item(import_id,playlist_item_id,video_id,position,etag,title,uploader,availability)
         VALUES($1,$2,$3,$4,'etag',$5,'Creator',$6)`,
        [snapshot, id, vid, pos, title, vid ? "available" : "metadata_unavailable"],
      );
      await db.query(
        `INSERT INTO playlist_decision(user_id,playlist_id,playlist_item_id,decision)
         VALUES('owner',$1,$2,$3)`,
        [playlist, id, dec],
      );
    }
  }

  await t.test(
    "draft preview skips missing video IDs, preserves intentional duplicates, creates private playlist, and verifies all copied items",
    async () => {
      await seed();
      const draft = await createCopyDraft(db, "owner", {
        playlist,
        snapshot,
        source: "keep",
        title: "Framer — Cleaned",
        description: "Kept tutorials only",
        privacy: "private",
      });
      assert.equal(draft.totalItems, 3);
      assert.equal(draft.skippedItems, 1);
      assert.equal(draft.estimatedQuota, 50 + 3 * 50 + 1);

      // Cross-user access is denied.
      await assert.rejects(
        approveChangePlan(db, "other", draft.id),
        /not found/,
      );

      await approveChangePlan(db, "owner", draft.id);
      const yt = mockYouTube();
      for (let i = 0; i < 10; i++) {
        await runChangePlanStep(db, "owner", draft.id, () => yt.client);
      }

      const final = await changePlanState(db, "owner", playlist, {
        plan: draft.id,
      });
      assert.equal(final.plan?.state, "complete");
      assert.equal(final.plan?.destination_privacy, "private");
      assert.equal(final.plan?.destination_playlist_id, "PL_dest_1");
      assert.equal(final.plan?.completed_items, 3);
      assert.equal(final.plan?.verified_items, 3);
      assert.equal(final.plan?.failed_items, 0);
      assert.equal(yt.postPlaylistCalls, 1);
      assert.equal(yt.postItemCalls, 3);
      assert.deepEqual(
        yt.destItems.map((i) => i.videoId),
        ["vid-a", "vid-b", "vid-a"],
      );
      assert.ok(final.operations.every((op) => op.status === "succeeded" && op.verified));
    },
  );

  await t.test(
    "approval requires YouTube write scope while read-only draft preview succeeds",
    async () => {
      await seed();
      await db.query(
        `UPDATE account SET scope=$1 WHERE id='acct-owner'`,
        [YOUTUBE_READ_SCOPE],
      );
      try {
        const draft = await createCopyDraft(db, "owner", {
          playlist,
          snapshot,
          source: "keep",
          title: "Needs write scope",
        });
        assert.equal(draft.totalItems, 3);
        await assert.rejects(
          approveChangePlan(db, "owner", draft.id),
          /Authorize YouTube playlist editing/,
        );
      } finally {
        await db.query(
          `UPDATE account SET scope=$1 WHERE id='acct-owner'`,
          [`${YOUTUBE_READ_SCOPE} ${YOUTUBE_WRITE_SCOPE}`],
        );
      }
    },
  );

  await t.test(
    "timeout after YouTube actually inserted reconciles on resume without creating duplicates",
    async () => {
      await seed();
      const draft = await createCopyDraft(db, "owner", {
        playlist,
        snapshot,
        source: "keep",
        title: "Reconcile inserted timeout",
      });
      await approveChangePlan(db, "owner", draft.id);
      const yt = mockYouTube({
        timeoutInsertOnce: { videoId: "vid-b", actuallyInserted: true },
      });

      // Step 1: create playlist; Step 2: inserts vid-a, times out on vid-b -> pauses with uncertain op.
      await runChangePlanStep(db, "owner", draft.id, () => yt.client);
      await runChangePlanStep(db, "owner", draft.id, () => yt.client);
      const paused = await changePlanState(db, "owner", playlist, {
        plan: draft.id,
      });
      assert.equal(paused.plan?.state, "paused");
      assert.equal(paused.plan?.error_code, "uncertain");
      assert.equal(paused.counts.uncertain, 1);

      // Resume: reconciles destination, detects vid-b already exists, NEVER re-posts vid-b!
      await changePlanAction(db, "owner", draft.id, "resume");
      for (let i = 0; i < 8; i++) {
        await runChangePlanStep(db, "owner", draft.id, () => yt.client);
      }
      const done = await changePlanState(db, "owner", playlist, {
        plan: draft.id,
      });
      assert.equal(done.plan?.state, "complete");
      assert.equal(done.plan?.verified_items, 3);
      assert.equal(yt.postItemCalls, 3);
      assert.deepEqual(
        yt.destItems.map((i) => i.videoId),
        ["vid-a", "vid-b", "vid-a"],
      );
    },
  );

  await t.test(
    "timeout where YouTube did not insert retries safely on resume and finishes complete",
    async () => {
      await seed();
      const draft = await createCopyDraft(db, "owner", {
        playlist,
        snapshot,
        source: "keep",
        title: "Reconcile absent timeout",
      });
      await approveChangePlan(db, "owner", draft.id);
      const yt = mockYouTube({
        timeoutInsertOnce: { videoId: "vid-b", actuallyInserted: false },
      });

      await runChangePlanStep(db, "owner", draft.id, () => yt.client);
      await runChangePlanStep(db, "owner", draft.id, () => yt.client);
      assert.equal(
        (await changePlanState(db, "owner", playlist, { plan: draft.id })).plan
          ?.state,
        "paused",
      );

      await changePlanAction(db, "owner", draft.id, "resume");
      for (let i = 0; i < 8; i++) {
        await runChangePlanStep(db, "owner", draft.id, () => yt.client);
      }
      const done = await changePlanState(db, "owner", playlist, {
        plan: draft.id,
      });
      assert.equal(done.plan?.state, "complete");
      assert.equal(yt.postItemCalls, 4); // 1 failed timeout + 3 actual inserts
      assert.deepEqual(
        yt.destItems.map((i) => i.videoId),
        ["vid-a", "vid-b", "vid-a"],
      );
    },
  );

  await t.test(
    "per-item unavailable video fails individually while remaining items copy and verify as partial",
    async () => {
      await seed();
      const draft = await createCopyDraft(db, "owner", {
        playlist,
        snapshot,
        source: "keep_and_later",
        title: "Keep + Later with 1 deleted",
      });
      assert.equal(draft.totalItems, 4);
      await approveChangePlan(db, "owner", draft.id);
      const yt = mockYouTube({
        failInsertVideoIds: {
          "vid-c": new AppError(
            "item_failed",
            "Video is unavailable or private on YouTube and could not be copied.",
            422,
          ),
        },
      });
      for (let i = 0; i < 10; i++) {
        await runChangePlanStep(db, "owner", draft.id, () => yt.client);
      }
      const result = await changePlanState(db, "owner", playlist, {
        plan: draft.id,
      });
      assert.equal(result.plan?.state, "partial");
      assert.equal(result.plan?.completed_items, 3);
      assert.equal(result.plan?.verified_items, 3);
      assert.equal(result.plan?.failed_items, 1);
      assert.equal(result.counts.failed, 1);
      const failedOp = result.operations.find((o) => o.status === "failed");
      assert.equal(failedOp?.video_id, "vid-c");
      assert.match(failedOp?.error_message || "", /unavailable/);
    },
  );

  await t.test(
    "quota pause stops cleanly mid-job and resumes without recreating destination playlist or duplicating items",
    async () => {
      await seed();
      const draft = await createCopyDraft(db, "owner", {
        playlist,
        snapshot,
        source: "keep",
        title: "Multi-day quota copy",
      });
      await approveChangePlan(db, "owner", draft.id);
      const yt = mockYouTube({ quotaAfterInserts: 1 });

      await runChangePlanStep(db, "owner", draft.id, () => yt.client); // create playlist
      await runChangePlanStep(db, "owner", draft.id, () => yt.client); // inserts 1, hits quota on 2nd
      const paused = await changePlanState(db, "owner", playlist, {
        plan: draft.id,
      });
      assert.equal(paused.plan?.state, "paused");
      assert.equal(paused.plan?.error_code, "quota");
      assert.equal(paused.plan?.completed_items, 1);
      assert.equal(paused.counts.pending, 2);

      // Resume after quota resets
      await changePlanAction(db, "owner", draft.id, "resume");
      for (let i = 0; i < 10; i++) {
        await runChangePlanStep(db, "owner", draft.id, () => yt.client);
      }
      const done = await changePlanState(db, "owner", playlist, {
        plan: draft.id,
      });
      assert.equal(done.plan?.state, "complete");
      assert.equal(done.plan?.verified_items, 3);
      assert.equal(yt.postPlaylistCalls, 1);
      assert.deepEqual(
        yt.destItems.map((i) => i.videoId),
        ["vid-a", "vid-b", "vid-a"],
      );
    },
  );

  await t.test("write quota budget enforces daily unit ceiling", async () => {
    await seed();
    const prior = process.env.YOUTUBE_DAILY_WRITE_QUOTA_BUDGET;
    process.env.YOUTUBE_DAILY_WRITE_QUOTA_BUDGET = "100";
    try {
      await reserveWriteQuota(db, "owner", 50);
      await reserveWriteQuota(db, "owner", 50);
      await assert.rejects(
        reserveWriteQuota(db, "owner", 50),
        /write quota budget/,
      );
    } finally {
      if (prior === undefined) delete process.env.YOUTUBE_DAILY_WRITE_QUOTA_BUDGET;
      else process.env.YOUTUBE_DAILY_WRITE_QUOTA_BUDGET = prior;
    }
  });
});
