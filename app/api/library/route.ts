import {
  getAuth,
  isEarlyAccessGated,
  isEmailAllowedForLibrary,
  missingConfiguration,
} from "@/server/auth";
import { database } from "@/server/db";
import { errorResponse } from "@/server/errors";
import { libraryState } from "@/server/library";
import { userWriteScope } from "@/server/youtube";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const earlyAccessOnly = isEarlyAccessGated();
    if (missingConfiguration().length)
      return Response.json({
        configured: false,
        earlyAccessOnly,
        invited: true,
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
        earlyAccessOnly,
        invited: true,
        user: null,
        hasWriteScope: false,
        playlists: [],
        jobs: [],
      });
    const invited = isEmailAllowedForLibrary(session.user.email);
    if (!invited) {
      return Response.json(
        {
          configured: true,
          earlyAccessOnly: true,
          invited: false,
          user: { name: session.user.name, email: session.user.email },
          hasWriteScope: false,
          playlists: [],
          jobs: [],
        },
        { headers: { "Cache-Control": "private, no-store" } },
      );
    }
    const db = database();
    const [state, hasWriteScope] = await Promise.all([
      libraryState(db, session.user.id),
      userWriteScope(db, session.user.id),
    ]);
    return Response.json(
      {
        configured: true,
        earlyAccessOnly,
        invited: true,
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
