import { loadEnvConfig } from "@next/env";
import { readFile } from "node:fs/promises";
import { getMigrations } from "better-auth/db/migration";
import { getAuth } from "../server/auth";
import { getPool } from "../server/db";

async function main() {
  loadEnvConfig(process.cwd());
  const pool = getPool();
  const schema = await pool.query(
    "SELECT to_regnamespace('playlist_app') IS NOT NULL AS exists",
  );
  // Hosted deployments can provision the schema with an administrator while
  // keeping the application role's database-wide CREATE privilege disabled.
  if (!schema.rows[0].exists) await pool.query("CREATE SCHEMA playlist_app");
  const plan = await getMigrations(getAuth().options);
  await plan.runMigrations();
  await pool.query(await readFile("db/001-library.sql", "utf8"));
  await pool.query(await readFile("db/002-review.sql", "utf8"));
  await pool.query(await readFile("db/003-ai-review.sql", "utf8"));
  await pool.query(await readFile("db/004-review-criteria.sql", "utf8"));
  await pool.query(await readFile("db/005-change-plans.sql", "utf8"));
  await pool.query(await readFile("db/006-waitlist.sql", "utf8"));
  await pool.query(await readFile("db/007-seo-pages.sql", "utf8"));
  console.log("Authentication, library, waitlist, and SEO schemas are ready.");
  await pool.end();
}
main().catch(() => {
  console.error(
    "Migration failed. Check database access and OAuth configuration.",
  );
  process.exitCode = 1;
});
