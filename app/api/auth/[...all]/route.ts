import { getAuth, YOUTUBE_READ_SCOPE } from "@/server/auth";
import { errorResponse } from "@/server/errors";

export const runtime = "nodejs";

async function handler(request: Request) {
  try {
    const path = decodeURIComponent(
      new URL(request.url).pathname.replace("/api/auth", ""),
    ).replace(/\/+$/, "");
    // Provider credentials are only used by trusted server code, never exposed
    // through Better Auth's otherwise available browser token endpoints.
    if (
      ![
        "/sign-in/social",
        "/callback/google",
        "/get-session",
        "/sign-out",
        "/error",
      ].includes(path)
    ) {
      return Response.json(
        { error: "This operation is server-only." },
        { status: 403 },
      );
    }
    if (path === "/sign-in/social" && request.method === "POST") {
      const body = await request
        .clone()
        .json()
        .catch(() => null);
      if (
        !body ||
        body.provider !== "google" ||
        body.idToken ||
        body.additionalParams ||
        (body.scopes &&
          (!Array.isArray(body.scopes) ||
            body.scopes.some((scope: string) => scope !== YOUTUBE_READ_SCOPE)))
      ) {
        return Response.json(
          { error: "Only the read-only Google connection is supported." },
          { status: 400 },
        );
      }
    }
    return await getAuth().handler(request);
  } catch (error) {
    return errorResponse(error);
  }
}

export { handler as GET, handler as POST };
