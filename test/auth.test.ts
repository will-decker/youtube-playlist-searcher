import test from "node:test";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { createPgConfig } from "@electric-sql/pglite/node-postgres";
import { Pool, type PoolConfig } from "pg";
import { getMigrations } from "better-auth/db/migration";
import { readFile } from "node:fs/promises";
import {
  getAllowedLibraryEmails,
  getAuth,
  isEarlyAccessGated,
  isEmailAllowedForLibrary,
  requireUser,
  YOUTUBE_READ_SCOPE,
  YOUTUBE_WRITE_SCOPE,
} from "../server/auth";
import { GET, POST } from "../app/api/auth/[...all]/route";
import { POST as reviewPost } from "../app/api/library/review/route";
import {
  POST as aiReviewPost,
  GET as aiReviewGet,
} from "../app/api/library/ai-review/route";
import {
  POST as changePlansPost,
  GET as changePlansGet,
} from "../app/api/library/change-plans/route";

test("OAuth uses the production auth adapter, private database schema, state and PKCE", async (t) => {
  const pg = new PGlite();
  await pg.exec(
    "CREATE SCHEMA playlist_app;SET search_path=playlist_app,public",
  );
  const pool = new Pool({
    ...createPgConfig(pg),
    max: 1,
  } as unknown as PoolConfig);
  (globalThis as typeof globalThis & { libraryPool?: Pool }).libraryPool = pool;
  const env = {
    DATABASE_URL: "postgres://fixture",
    GOOGLE_CLIENT_ID: "fixture.apps.googleusercontent.com",
    GOOGLE_CLIENT_SECRET: "fixture-google-secret",
    BETTER_AUTH_SECRET:
      "fixture-auth-secret-with-more-than-thirty-two-characters",
    BETTER_AUTH_URL: "http://localhost:3000",
  };
  const previous = Object.fromEntries(
    Object.keys(env).map((key) => [key, process.env[key]]),
  );
  Object.assign(process.env, env);
  t.after(async () => {
    await pool.end();
    await pg.close();
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  const auth = getAuth();
  const migrations = await getMigrations(auth.options);
  await migrations.runMigrations();
  await pool.query(await readFile("db/001-library.sql", "utf8"));
  await pool.query(await readFile("db/002-review.sql", "utf8"));
  const tables = await pool.query(
    "SELECT table_schema,table_name FROM information_schema.tables WHERE table_name IN ('user','account','session','library_playlist')",
  );
  assert.equal(tables.rows.length, 4);
  assert.ok(tables.rows.every((row) => row.table_schema === "playlist_app"));
  assert.equal(auth.options.account?.encryptOAuthTokens, true);

  await t.test("unauthenticated library access is rejected", async () => {
    await assert.rejects(
      requireUser(new Request("http://localhost:3000/api/library/items")),
      /Connect your Google account/,
    );
  });
  await t.test(
    "AI routes enforce origin and authentication before accessing data or providers",
    async () => {
      assert.equal(
        (
          await aiReviewGet(
            new Request(
              "http://localhost:3000/api/library/ai-review?playlist=PL_fixture",
            ),
          )
        ).status,
        401,
      );
      for (const [origin, status] of [
        ["https://foreign.example", 403],
        ["http://localhost:3000", 401],
      ] as const) {
        assert.equal(
          (
            await aiReviewPost(
              new Request("http://localhost:3000/api/library/ai-review", {
                method: "POST",
                headers: { Origin: origin, "Content-Type": "application/json" },
                body: JSON.stringify({ action: "start" }),
              }),
            )
          ).status,
          status,
        );
      }
    },
  );
  await t.test(
    "review writes require both the application origin and a signed-in user",
    async () => {
      for (const [origin, status] of [
        ["https://foreign.example", 403],
        ["http://localhost:3000", 401],
      ] as const) {
        const response = await reviewPost(
          new Request("http://localhost:3000/api/library/review", {
            method: "POST",
            headers: { Origin: origin, "Content-Type": "application/json" },
            body: JSON.stringify({ decision: "keep" }),
          }),
        );
        assert.equal(response.status, status);
      }
      assert.equal(
        (
          await pool.query(
            "SELECT count(*)::int AS count FROM playlist_decision",
          )
        ).rows[0].count,
        0,
      );
    },
  );
  await t.test(
    "sign-in requests only read-only YouTube access with offline consent and PKCE",
    async () => {
      const response = await POST(
        new Request("http://localhost:3000/api/auth/sign-in/social", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Origin: "http://localhost:3000",
          },
          body: JSON.stringify({ provider: "google", callbackURL: "/library" }),
        }),
      );
      assert.equal(response.status, 200);
      const data = await response.json();
      const url = new URL(data.url);
      assert.equal(url.origin, "https://accounts.google.com");
      assert.ok(
        url.searchParams.get("scope")?.split(" ").includes(YOUTUBE_READ_SCOPE),
      );
      assert.ok(!url.searchParams.get("scope")?.includes("youtube.force-ssl"));
      assert.equal(url.searchParams.get("access_type"), "offline");
      assert.ok(url.searchParams.get("state"));
      assert.ok(url.searchParams.get("code_challenge"));
      assert.match(response.headers.get("set-cookie") || "", /httponly/i);
    },
  );
  await t.test(
    "browser cannot request provider tokens, even with a trailing slash",
    async () => {
      for (const path of [
        "get-access-token",
        "get-access-token/",
        "refresh-token",
        "account-info",
      ]) {
        const response = await POST(
          new Request(`http://localhost:3000/api/auth/${path}`, {
            method: "POST",
          }),
        );
        assert.equal(response.status, 403);
      }
    },
  );
  await t.test(
    "caller cannot upgrade to write scopes or inject a token",
    async () => {
      for (const extra of [
        { scopes: ["https://www.googleapis.com/auth/youtube"] },
        { idToken: { token: "untrusted" } },
        { additionalParams: { scope: "write" } },
      ]) {
        const response = await POST(
          new Request("http://localhost:3000/api/auth/sign-in/social", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Origin: "http://localhost:3000",
            },
            body: JSON.stringify({ provider: "google", ...extra }),
          }),
        );
        assert.equal(response.status, 400);
      }
    },
  );
  await t.test("malformed sign-in bodies return a client error", async () => {
    for (const body of ["null", "{invalid-json"]) {
      const response = await POST(
        new Request("http://localhost:3000/api/auth/sign-in/social", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body,
        }),
      );
      assert.equal(response.status, 400);
    }
  });
  await t.test(
    "unsolicited OAuth callback cannot establish a session",
    async () => {
      const response = await GET(
        new Request(
          "http://localhost:3000/api/auth/callback/google?state=unissued&code=unissued",
        ),
      );
      assert.ok(response.status >= 300);
      const sessions = await pool.query(
        "SELECT count(*)::int AS count FROM session",
      );
      assert.equal(sessions.rows[0].count, 0);
    },
  );
  await t.test(
    "incremental write-scope linking enforces origin, authentication, and exact scope",
    async () => {
      // Foreign origin rejected before auth
      assert.equal(
        (
          await POST(
            new Request("http://localhost:3000/api/auth/link-social", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Origin: "https://foreign.example",
              },
              body: JSON.stringify({
                provider: "google",
                scopes: [YOUTUBE_WRITE_SCOPE],
              }),
            }),
          )
        ).status,
        403,
      );
      // Arbitrary or extra scopes rejected
      for (const badBody of [
        { provider: "google", scopes: [YOUTUBE_READ_SCOPE] },
        { provider: "google", scopes: [YOUTUBE_WRITE_SCOPE, "https://www.googleapis.com/auth/drive"] },
        { provider: "google", scopes: [YOUTUBE_WRITE_SCOPE], idToken: { token: "bad" } },
      ]) {
        assert.equal(
          (
            await POST(
              new Request("http://localhost:3000/api/auth/link-social", {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  Origin: "http://localhost:3000",
                },
                body: JSON.stringify(badBody),
              }),
            )
          ).status,
          400,
        );
      }
      // Unauthenticated caller with exact valid scope still rejected (401)
      assert.equal(
        (
          await POST(
            new Request("http://localhost:3000/api/auth/link-social", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Origin: "http://localhost:3000",
              },
              body: JSON.stringify({
                provider: "google",
                scopes: [YOUTUBE_WRITE_SCOPE],
                callbackURL: "/library",
              }),
            }),
          )
        ).status,
        401,
      );
    },
  );
  await t.test(
    "change-plans routes enforce origin and authentication",
    async () => {
      assert.equal(
        (
          await changePlansGet(
            new Request(
              "http://localhost:3000/api/library/change-plans?playlist=PL_fixture",
            ),
          )
        ).status,
        401,
      );
      for (const [origin, status] of [
        ["https://foreign.example", 403],
        ["http://localhost:3000", 401],
      ] as const) {
        assert.equal(
          (
            await changePlansPost(
              new Request("http://localhost:3000/api/library/change-plans", {
                method: "POST",
                headers: { Origin: origin, "Content-Type": "application/json" },
                body: JSON.stringify({ action: "draft" }),
              }),
            )
          ).status,
          status,
        );
      }
    },
  );
  await t.test(
    "early-access beta gate and email allowlist enforce invite-only access cleanly",
    () => {
      // Unrestricted when neither env var is set (local dev)
      assert.equal(isEarlyAccessGated({}), false);
      assert.deepEqual(getAllowedLibraryEmails({}), []);
      assert.equal(isEmailAllowedForLibrary("anyone@example.com", {}), true);

      // Flag-only enables Early Access UI without blocking local/test emails
      assert.equal(
        isEarlyAccessGated({ LIBRARY_EARLY_ACCESS_ONLY: "true" }),
        true,
      );
      assert.equal(
        isEmailAllowedForLibrary("anyone@example.com", {
          LIBRARY_EARLY_ACCESS_ONLY: "true",
        }),
        true,
      );

      // Allowlist enables gating AND restricts access case-insensitively
      const prodEnv = {
        LIBRARY_EARLY_ACCESS_ONLY: "true",
        LIBRARY_ALLOWED_EMAILS: " Owner@VidListPro.com, tester@example.com ",
      };
      assert.equal(isEarlyAccessGated(prodEnv), true);
      assert.deepEqual(getAllowedLibraryEmails(prodEnv), [
        "owner@vidlistpro.com",
        "tester@example.com",
      ]);
      assert.equal(
        isEmailAllowedForLibrary("owner@vidlistpro.com", prodEnv),
        true,
      );
      assert.equal(
        isEmailAllowedForLibrary("TESTER@EXAMPLE.COM", prodEnv),
        true,
      );
      assert.equal(
        isEmailAllowedForLibrary("stranger@example.com", prodEnv),
        false,
      );
      assert.equal(isEmailAllowedForLibrary(null, prodEnv), false);
    },
  );
});
