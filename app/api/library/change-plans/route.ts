import { requireOrigin, requireUser } from "@/server/auth";
import {
  approveChangePlan,
  changePlanAction,
  changePlanState,
  createCopyDraft,
  runChangePlanStep,
} from "@/server/change-plans";
import { database } from "@/server/db";
import { AppError, errorResponse } from "@/server/errors";
import { youtubeClient } from "@/server/youtube";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const json = (value: unknown, status = 200) =>
  Response.json(value, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });

export async function GET(request: Request) {
  try {
    const user = await requireUser(request);
    const params = new URL(request.url).searchParams;
    return json(
      await changePlanState(database(), user.id, params.get("playlist") || "", {
        plan: params.get("plan") || undefined,
        status: params.get("status") || undefined,
        page: Number(params.get("page") || 1),
      }),
    );
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    requireOrigin(request);
    const user = await requireUser(request);
    const text = await request.text();
    if (text.length > 2_000_000)
      throw new AppError("invalid", "Request is too large.", 413);
    let body: Record<string, unknown>;
    try {
      body = JSON.parse(text);
    } catch {
      throw new AppError("invalid", "Invalid change plan request.");
    }
    if (!body || typeof body !== "object" || Array.isArray(body))
      throw new AppError("invalid", "Invalid change plan request.");

    const db = database();
    if (body.action === "draft") {
      return json(await createCopyDraft(db, user.id, body), 201);
    }
    if (typeof body.plan !== "string")
      throw new AppError("invalid", "Choose a change plan.");
    if (body.action === "approve") {
      return json(await approveChangePlan(db, user.id, body.plan));
    }
    if (body.action === "step") {
      await runChangePlanStep(db, user.id, body.plan, (current) =>
        youtubeClient(db, current.user_id, current.account_id),
      );
      return json({ ok: true });
    }
    if (body.action === "resume" || body.action === "cancel") {
      await changePlanAction(db, user.id, body.plan, body.action);
      return json({ ok: true });
    }
    throw new AppError("invalid", "Unknown change plan action.");
  } catch (error) {
    return errorResponse(error);
  }
}
