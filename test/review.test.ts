import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import type { Database } from "../server/db";
import { libraryItems, parseReviewFilters } from "../server/library";
import { saveDecisions } from "../server/review";

const playlist = "PL_review_fixture";
function adapter(pg: PGlite): Database {
  return {
    query: (sql, params) => pg.query(sql, params),
    transaction: (work) =>
      pg.transaction((tx) =>
        work({
          query: (sql, params) => tx.query(sql, params),
          transaction: () => {
            throw Error("No nested transaction");
          },
        }),
      ),
  };
}
test("review workspace queries and persistent decisions use the full owned snapshot", async (t) => {
  const pg = new PGlite();
  const db = adapter(pg);
  t.after(() => pg.close());
  await pg.exec(`CREATE SCHEMA playlist_app; SET search_path=playlist_app,public;
    CREATE TABLE "user"(id text PRIMARY KEY); CREATE TABLE account(id text PRIMARY KEY);
    INSERT INTO "user" VALUES('owner'),('other'); INSERT INTO account VALUES('account');`);
  for (const file of ["001-library", "002-review"])
    await pg.exec(await readFile(`db/${file}.sql`, "utf8"));
  const snapshot = randomUUID();
  await pg.query(
    `INSERT INTO library_playlist(user_id,youtube_id,channel_id,title,privacy) VALUES('owner',$1,'channel','Review','private'),('other',$1,'channel','Other','private')`,
    [playlist],
  );
  await pg.query(
    `INSERT INTO import_job(id,user_id,playlist_id,account_id,expected_count,state) VALUES($1,'owner',$2,'account',101,'complete');`,
    [snapshot, playlist],
  );
  await pg.query(
    `UPDATE library_playlist SET active_import_id=$1 WHERE user_id='owner'`,
    [snapshot],
  );
  await pg.query(
    `INSERT INTO import_item(import_id,playlist_item_id,video_id,position,etag,title,uploader,published_at,added_at,duration,availability)
    SELECT $1,'member-'||n,CASE WHEN n IN(0,80) THEN 'duplicate' ELSE 'video-'||n END,n,'etag','Video '||lpad(n::text,3,'0'),
    CASE WHEN n=0 THEN '100% Creator' ELSE 'Creator' END,
    CASE WHEN n=100 THEN NULL ELSE '2020-01-01T00:00:00Z'::timestamptz+n*interval '1 day' END,
    '2026-10-01T00:00:00Z'::timestamptz,
    CASE n WHEN 0 THEN 'PT2M' WHEN 1 THEN 'PT60S' WHEN 2 THEN 'PT1H' WHEN 3 THEN 'P1DT2H' WHEN 100 THEN 'invalid' ELSE 'PT10M' END,
    CASE WHEN n=100 THEN 'metadata_unavailable' ELSE 'available' END FROM generate_series(0,100) n`,
    [snapshot],
  );
  const get = (
    filters: Record<string, unknown> = {},
    page = 1,
    selection = false,
  ) =>
    libraryItems(db, "owner", playlist, "", page, snapshot, filters, selection);
  let revision = 0;
  const save = async (ids: string[], decision: string) => {
    const r = await saveDecisions(db, "owner", {
      playlist,
      snapshot,
      revision,
      ids,
      decision,
    });
    revision = r.revision;
    return r;
  };

  await t.test(
    "all-match selection spans pages; duplicate detection precedes pagination",
    async () => {
      assert.equal((await get()).items.length, 50);
      assert.equal((await get({}, 3)).items[0].position, 100);
      assert.equal((await get({}, 1, true)).selectionIds?.length, 101);
      const duplicates = await get({ duplicates: "duplicates" });
      assert.deepEqual(
        duplicates.items.map((x) => x.position),
        [0, 80],
      );
      assert.equal(duplicates.items[0].duplicate_count, 2);
    },
  );
  await t.test(
    "numeric duration sort handles hours, days and unknown values",
    async () => {
      assert.equal((await get({ sort: "duration_asc" })).items[0].position, 1);
      assert.equal(
        (await get({ sort: "duration_desc" })).items[0].duration_seconds,
        93600,
      );
      assert.equal(
        (await get({ sort: "duration_desc" }, 3)).items[0].duration_seconds,
        null,
      );
      assert.equal((await get({ duration: "short" })).total, 2);
      assert.equal((await get({ duration: "long" })).total, 2);
      assert.equal((await get({ duration: "unknown" })).items[0].position, 100);
    },
  );
  await t.test(
    "sorts are stable and date, creator and availability filters combine",
    async () => {
      assert.equal(
        (await get({ sort: "published_desc" })).items[0].position,
        99,
      );
      assert.equal(
        (await get({ sort: "published_desc" }, 3)).items[0].position,
        100,
      );
      assert.equal(
        (await get({ sort: "added_desc" }, 2)).items[0].position,
        50,
      );
      assert.equal(
        (await get({ from: "2020-01-01", to: "2020-01-01" })).total,
        1,
      );
      assert.equal(
        (
          await get({
            dateField: "added",
            from: "2026-10-01",
            to: "2026-10-01",
          })
        ).total,
        101,
      );
      assert.equal((await get({ creator: "100%" })).total, 1);
      assert.equal(
        (await get({ availability: "unavailable" })).items[0].position,
        100,
      );
      assert.equal(
        (await get({ availability: "unavailable", duration: "short" })).total,
        0,
      );
      assert.throws(
        () => parseReviewFilters({ sort: "position;DROP TABLE account" }),
        /Invalid/,
      );
      assert.throws(
        () => parseReviewFilters({ from: "2026-02-30" }),
        /valid date/,
      );
      assert.throws(
        () => parseReviewFilters({ from: "2026-02-01", to: "2026-01-01" }),
        /start date/,
      );
    },
  );
  await t.test(
    "bulk decisions persist across pages and keep protects each occurrence independently",
    async () => {
      await save(["member-0", "member-50", "member-100"], "keep");
      const marked = await save(
        ["member-0", "member-1", "member-80"],
        "remove",
      );
      assert.deepEqual(
        { changed: marked.changed, protected: marked.protected },
        { changed: 2, protected: 1 },
      );
      assert.equal((await get({ decision: "keep" })).total, 3);
      assert.deepEqual(
        (await get({ decision: "remove" })).items.map((i) => i.position),
        [1, 80],
      );
      assert.equal((await get()).summary.unreviewed, 96);
      assert.equal((await save(["member-0"], "later")).protected, 1);
      await save(["member-0"], "unreviewed");
      await save(["member-0"], "later");
      assert.equal((await get({ decision: "later" })).items[0].position, 0);
    },
  );
  await t.test(
    "cross-user, stale revision, stale snapshot and unknown IDs cannot write",
    async () => {
      const valid = {
        playlist,
        snapshot,
        revision,
        ids: ["member-3"],
        decision: "later",
      };
      await assert.rejects(saveDecisions(db, "other", valid), /changed/);
      await assert.rejects(saveDecisions(db, "missing", valid), /not found/);
      await assert.rejects(
        saveDecisions(db, "owner", { ...valid, revision: revision - 1 }),
        /changed/,
      );
      await assert.rejects(
        saveDecisions(db, "owner", { ...valid, snapshot: randomUUID() }),
        /changed/,
      );
      await assert.rejects(
        saveDecisions(db, "owner", {
          ...valid,
          ids: ["member-3", "foreign-item"],
        }),
        /no longer/,
      );
      assert.equal(
        (await get()).items.find((i) => i.position === 3)?.decision,
        "unreviewed",
      );
      assert.equal((await libraryItems(db, "other", playlist, "", 1)).total, 0);
    },
  );
  await t.test(
    "conflicting bulk saves serialize; one stale writer is rejected",
    async () => {
      const body = { playlist, snapshot, revision, ids: ["member-4"] };
      const outcomes = await Promise.allSettled([
        saveDecisions(db, "owner", { ...body, decision: "keep" }),
        saveDecisions(db, "owner", { ...body, decision: "remove" }),
      ]);
      assert.equal(outcomes.filter((r) => r.status === "fulfilled").length, 1);
      assert.equal(outcomes.filter((r) => r.status === "rejected").length, 1);
    },
  );
  await t.test(
    "snapshot replacement preserves memberships' decisions but new occurrences start unreviewed",
    async () => {
      const next = randomUUID();
      await pg.query(
        `INSERT INTO import_job(id,user_id,playlist_id,account_id,expected_count,state) VALUES($1,'owner',$2,'account',2,'complete')`,
        [next, playlist],
      );
      await pg.query(
        `INSERT INTO import_item(import_id,playlist_item_id,video_id,position,etag,title,availability)
      VALUES($1,'member-50','video-50',0,'new','Updated title','available'),($1,'replacement','video-50',1,'new','Another occurrence','available')`,
        [next],
      );
      await pg.query(
        `UPDATE library_playlist SET active_import_id=$1 WHERE user_id='owner'`,
        [next],
      );
      await pg.query("DELETE FROM import_job WHERE id=$1", [snapshot]);
      const after = await libraryItems(db, "owner", playlist, "", 1, next);
      assert.deepEqual(
        after.items.map((i) => i.decision),
        ["keep", "unreviewed"],
      );
      assert.equal(after.items[0].title, "Updated title");
      await assert.rejects(get(), /newer import/);
      // No fixture decisions survive deletion of the owning playlist.
      await pg.query("DELETE FROM library_playlist WHERE user_id='owner'");
      assert.equal(
        (
          await pg.query<{ count: number }>(
            "SELECT count(*)::int AS count FROM playlist_decision",
          )
        ).rows[0].count,
        0,
      );
    },
  );
});
