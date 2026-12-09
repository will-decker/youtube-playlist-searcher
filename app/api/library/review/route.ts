import { requireOrigin, requireUser } from "@/server/auth";
import { database } from "@/server/db";
import { AppError, errorResponse } from "@/server/errors";
import { saveDecisions } from "@/server/review";

export const runtime = "nodejs";
export async function POST(request: Request) {
  try {
    requireOrigin(request);
    const user = await requireUser(request);
    const text = await request.text();
    if (text.length > 2_000_000)
      throw new AppError("invalid", "Selection is too large.", 413);
    let body: Record<string, unknown>;
    try {
      body = JSON.parse(text);
    } catch {
      throw new AppError("invalid", "Invalid review request.");
    }
    if (!body || typeof body !== "object" || Array.isArray(body))
      throw new AppError("invalid", "Invalid review request.");
    return Response.json(await saveDecisions(database(), user.id, body), {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
