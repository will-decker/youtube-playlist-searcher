import { getAuth, missingConfiguration } from "@/server/auth";
import { database } from "@/server/db";
import { errorResponse } from "@/server/errors";
import { libraryState } from "@/server/library";
import { userWriteScope } from "@/server/youtube";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    if (missingConfiguration().length)
      return Response.json({
        configured: false,
        user: null,
        hasWriteScope: false,
        playlists: [],
        jobs: [],
      });
    const session = await getAuth().api.getSession({
      headers: request.headers,
    });
    if (!session)
      return Response.json({
        configured: true,
        user: null,
        hasWriteScope: false,
        playlists: [],
        jobs: [],
      });
    const db = database();
    const [state, hasWriteScope] = await Promise.all([
      libraryState(db, session.user.id),
      userWriteScope(db, session.user.id),
    ]);
    return Response.json(
      {
        configured: true,
        user: { name: session.user.name, email: session.user.email },
        hasWriteScope,
        ...state,
      },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch (error) {
    return errorResponse(error);
  }
}
