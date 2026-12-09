import { requireOrigin, requireUser } from "@/server/auth";
import { database } from "@/server/db";
import { AppError, errorResponse } from "@/server/errors";
import {
  aiReviewState,
  changeAiReview,
  reviewAiSuggestions,
  runAiReviewStep,
  startAiReview,
} from "@/server/ai-review";
import { reviewConfigured } from "@/server/ai-review-provider";
import {
  saveReviewPurpose,
  scanReviewCriteria,
} from "@/server/review-criteria";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 90;
const json = (value: unknown) =>
  Response.json(value, { headers: { "Cache-Control": "private, no-store" } });
export async function GET(request: Request) {
  try {
    const user = await requireUser(request),
      p = new URL(request.url).searchParams;
    return json(
      await aiReviewState(database(), user.id, p.get("playlist") || "", {
        run: p.get("run") || undefined,
        page: Number(p.get("page") || 1),
        filter: p.get("filter") || undefined,
        pageSize: Number(p.get("pageSize") || 20),
      }),
    );
  } catch (e) {
    return errorResponse(e);
  }
}
export async function POST(request: Request) {
  try {
    requireOrigin(request);
    const user = await requireUser(request),
      text = await request.text();
    if (text.length > 2_000_000)
      throw new AppError("invalid", "Request is too large.", 413);
    let body: Record<string, unknown>;
    try {
      body = JSON.parse(text);
    } catch {
      throw new AppError("invalid", "Invalid review request.");
    }
    if (!body || typeof body !== "object" || Array.isArray(body))
      throw new AppError("invalid", "Invalid review request.");
    const db = database();
    if (body.action === "save_purpose")
      return json(await saveReviewPurpose(db, user.id, body));
    if (body.action === "scan_criteria") {
      if (!reviewConfigured())
        throw new AppError(
          "ai_setup",
          "AI review is not configured on this server.",
          503,
        );
      return json(await scanReviewCriteria(db, user.id, body));
    }
    if (body.action === "start") {
      if (!reviewConfigured())
        throw new AppError(
          "ai_setup",
          "AI review is not configured on this server.",
          503,
        );
      return json(await startAiReview(db, user.id, body));
    }
    if (
      body.action === "approve" ||
      body.action === "dismiss" ||
      body.action === "decide" ||
      body.action === "undo"
    )
      return json(await reviewAiSuggestions(db, user.id, body));
    if (typeof body.run !== "string")
      throw new AppError("invalid", "Choose an AI review.");
    if (body.action === "step") await runAiReviewStep(db, user.id, body.run);
    else if (body.action === "resume" || body.action === "cancel")
      await changeAiReview(db, user.id, body.run, body.action);
    else throw new AppError("invalid", "Unknown AI review action.");
    return json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
