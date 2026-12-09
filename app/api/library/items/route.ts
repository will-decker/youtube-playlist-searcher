import { requireUser } from "@/server/auth";
import { database } from "@/server/db";
import { AppError, errorResponse } from "@/server/errors";
import { libraryItems } from "@/server/library";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const user = await requireUser(request);
    const params = new URL(request.url).searchParams;
    const playlist = params.get("playlist") || "";
    const page = Number(params.get("page") || 1);
    const query = params.get("q") || "";
    if (
      !/^[\w-]{10,150}$/.test(playlist) ||
      !Number.isInteger(page) ||
      page < 1 ||
      page > 100000 ||
      query.length > 200
    )
      throw new AppError("invalid", "Invalid playlist search.");
    return Response.json(
      await libraryItems(
        database(),
        user.id,
        playlist,
        query,
        page,
        params.get("snapshot") || undefined,
        Object.fromEntries(params),
        params.get("selection") === "all",
      ),
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return errorResponse(error);
  }
}
