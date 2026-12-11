import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import type { Database } from "../server/db";
import { AppError } from "../server/errors";
import { normalizeWaitlistEmail, saveWaitlistSignup } from "../server/waitlist";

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

test("waitlist migration and saveWaitlistSignup store normalized signups safely", async (t) => {
  const pg = new PGlite();
  const db = adapter(pg);
  t.after(() => pg.close());

  await pg.exec(`CREATE SCHEMA playlist_app; SET search_path = playlist_app, public;`);
  await pg.exec(await readFile("db/006-waitlist.sql", "utf8"));

  await t.test("valid signup persists normalized email and optional fields", async () => {
    const saved = await saveWaitlistSignup(db, {
      email: "  Editor@VidListPro.com ",
      playlistSize: "500-1,000 videos",
      primaryGoal: "Clean up & triage an overgrown playlist",
      sourcePath: "/#waitlist",
    });

    assert.equal(saved.email, "editor@vidlistpro.com");
    assert.equal(saved.playlistSize, "500-1,000 videos");
    assert.equal(saved.primaryGoal, "Clean up & triage an overgrown playlist");
    assert.equal(saved.sourcePath, "/#waitlist");
    assert.equal(saved.alreadyRegistered, false);
    assert.match(saved.id, /^[0-9a-f-]{36}$/i);
    assert.ok(!Number.isNaN(Date.parse(saved.createdAt)));
  });

  await t.test("duplicate email is idempotent regardless of case or whitespace", async () => {
    const first = await saveWaitlistSignup(db, {
      email: "curator@example.org",
      playlistSize: "200-500 videos",
      primaryGoal: "Remove duplicates & unavailable videos",
      sourcePath: "/search",
    });

    const duplicate = await saveWaitlistSignup(db, {
      email: "  CURATOR@EXAMPLE.ORG  ",
      playlistSize: "1,000+ videos",
      primaryGoal: "AI criteria review",
      sourcePath: "/",
    });

    assert.equal(duplicate.alreadyRegistered, true);
    assert.equal(duplicate.id, first.id);
    assert.equal(duplicate.email, "curator@example.org");
    assert.equal(duplicate.playlistSize, "200-500 videos");
    assert.equal(duplicate.primaryGoal, "Remove duplicates & unavailable videos");
    assert.equal(duplicate.sourcePath, "/search");

    const count = await pg.query<{ total: string }>(
      `SELECT count(*)::text AS total FROM playlist_app.waitlist_signup WHERE email = $1`,
      ["curator@example.org"],
    );
    assert.equal(count.rows[0].total, "1");
  });

  await t.test("invalid emails are rejected with 400 AppError", async () => {
    const invalidInputs: unknown[] = [
      "",
      "   ",
      "not-an-email",
      "missing-domain@",
      "@missing-local.com",
      "no-tld@example",
      "double..dot@example.com",
      "space in@example.com",
      123,
      null,
      undefined,
      `${"a".repeat(65)}@example.com`,
    ];

    for (const candidate of invalidInputs) {
      await assert.rejects(
        () => saveWaitlistSignup(db, { email: candidate }),
        (error: unknown) => {
          assert.ok(error instanceof AppError);
          assert.equal(error.code, "invalid_email");
          assert.equal(error.status, 400);
          return true;
        },
      );
    }

    assert.equal(normalizeWaitlistEmail("  USER+tag@Sub.Domain.io "), "user+tag@sub.domain.io");
  });

  await t.test("waitlist_signup lives in playlist_app with RLS enabled and PUBLIC revoked", async () => {
    const tableInfo = await pg.query<{
      nspname: string;
      relname: string;
      relrowsecurity: boolean;
      public_select: boolean;
      public_insert: boolean;
    }>(
      `SELECT
         n.nspname,
         c.relname,
         c.relrowsecurity,
         has_table_privilege('public', c.oid, 'SELECT') AS public_select,
         has_table_privilege('public', c.oid, 'INSERT') AS public_insert
       FROM pg_class c
       JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = 'playlist_app' AND c.relname = 'waitlist_signup'`,
    );

    assert.equal(tableInfo.rows.length, 1);
    assert.equal(tableInfo.rows[0].relrowsecurity, true);
    assert.equal(tableInfo.rows[0].public_select, false);
    assert.equal(tableInfo.rows[0].public_insert, false);
  });
});
