import { loadEnvConfig } from "@next/env";
import { database, getPool } from "../server/db";
import {
  cleanupStoredData,
  runImportStep,
  type ImportJob,
} from "../server/imports";
import { youtubeClient } from "../server/youtube";
import { runAiReviewStep } from "../server/ai-review";
import { runChangePlanStep } from "../server/change-plans";

async function main() {
  loadEnvConfig(process.cwd());
  const db = database();
  let stopping = false;
  process.on("SIGINT", () => {
    stopping = true;
  });
  process.on("SIGTERM", () => {
    stopping = true;
  });
  let cleaned = 0;
  console.log(
    "Library worker ready. Press Ctrl+C to stop after the current page.",
  );
  while (!stopping) {
    if (Date.now() - cleaned > 60 * 60 * 1000) {
      await cleanupStoredData(db);
      cleaned = Date.now();
    }
    const result =
      await db.query<ImportJob>(`SELECT * FROM import_job WHERE state IN ('queued','running')
      AND (lease_until IS NULL OR lease_until<now()) ORDER BY updated_at LIMIT 1`);
    const job = result.rows[0];
    if (job)
      await runImportStep(db, job.id, job.user_id, (current) =>
        youtubeClient(db, current.user_id, current.account_id),
      );
    const aiJob = (
      await db.query<{ id: string; user_id: string }>(
        "SELECT id,user_id FROM ai_review_run WHERE state IN ('queued','running') AND (lease_until IS NULL OR lease_until<now()) ORDER BY updated_at LIMIT 1",
      )
    ).rows[0];
    if (aiJob) await runAiReviewStep(db, aiJob.user_id, aiJob.id);
    const planJob = (
      await db.query<{ id: string; user_id: string }>(
        "SELECT id,user_id FROM change_plan WHERE state IN ('queued','running','verifying') AND (lease_until IS NULL OR lease_until<now()) ORDER BY updated_at LIMIT 1",
      )
    ).rows[0];
    if (planJob)
      await runChangePlanStep(db, planJob.user_id, planJob.id, (current) =>
        youtubeClient(db, current.user_id, current.account_id),
      );
    if (!job && !aiJob && !planJob)
      await new Promise((resolve) => setTimeout(resolve, 2000));
  }
  await getPool().end();
}
main().catch(() => {
  console.error(
    "Worker stopped. Check database and OAuth configuration; saved imports can resume.",
  );
  process.exitCode = 1;
});
