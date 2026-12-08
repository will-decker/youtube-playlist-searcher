import type { Database } from "./db";
import { AppError } from "./errors";
export async function reserveAiBudget(db: Database, userId: string) {
  const configured = Number(process.env.AI_REVIEW_DAILY_CALL_BUDGET || 100);
  const limit =
    Number.isSafeInteger(configured) && configured > 0 && configured <= 1000
      ? configured
      : 100;
  for (const bucket of ["ai:project", `ai:user:${userId}`]) {
    await db.query(
      "INSERT INTO api_budget(bucket,day,calls) VALUES($1,(now() AT TIME ZONE 'UTC')::date,0) ON CONFLICT DO NOTHING",
      [bucket],
    );
    const result = await db.query(
      "UPDATE api_budget SET calls=calls+1 WHERE bucket=$1 AND day=(now() AT TIME ZONE 'UTC')::date AND calls<$2 RETURNING calls",
      [bucket, limit],
    );
    if (!result.rows.length)
      throw new AppError(
        "ai_budget",
        "The daily AI review request limit is reached. Resume tomorrow or adjust the server budget.",
        429,
      );
  }
}
