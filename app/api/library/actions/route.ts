import { getAuth, requireOrigin, requireUser } from "@/server/auth";
import { database } from "@/server/db";
import { AppError, errorResponse } from "@/server/errors";
import {
  changeImport,
  runImportStep,
  savePlaylist,
  startImport,
} from "@/server/imports";
import { googleAccount, youtubeClient } from "@/server/youtube";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request) {
  try {
    requireOrigin(request);
    const text = await request.text();
    if (text.length > 4096)
      throw new AppError("invalid", "Request is too large.", 413);
    let body: Record<string, unknown>;
    try {
      body = JSON.parse(text);
    } catch {
      throw new AppError("invalid", "Invalid request.");
    }
    if (!body || typeof body !== "object")
      throw new AppError("invalid", "Invalid request.");
    const user = await requireUser(request, {
      allowUninvited: body.action === "disconnect",
    });
    const db = database();
    if (body.action === "disconnect") {
      let revoked = false;
      try {
        const account = await googleAccount(db, user.id);
        const token = await getAuth().api.getAccessToken({
          body: { accountId: account.id, userId: user.id },
        });
        if (token.accessToken) {
          const response = await fetch("https://oauth2.googleapis.com/revoke", {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams({ token: token.accessToken }),
            signal: AbortSignal.timeout(10_000),
          });
          revoked = response.ok;
        }
      } catch {
        /* Local deletion must succeed even if Google is unreachable. */
      }
      await db.transaction(async (tx) => {
        await tx.query("DELETE FROM library_playlist WHERE user_id=$1", [
          user.id,
        ]);
        await tx.query('DELETE FROM session WHERE "userId"=$1', [user.id]);
        await tx.query('DELETE FROM account WHERE "userId"=$1', [user.id]);
        await tx.query("DELETE FROM api_budget WHERE bucket=ANY($1::text[])", [
          [`user:${user.id}`, `ai:user:${user.id}`, `yt_write:user:${user.id}`],
        ]);
        await tx.query('DELETE FROM "user" WHERE id=$1', [user.id]);
      });
      return Response.json({ deleted: true, revoked });
    }
    if (
      body.action === "resume" ||
      body.action === "cancel" ||
      body.action === "step"
    ) {
      if (typeof body.id !== "string" || !/^[0-9a-f-]{36}$/.test(body.id))
        throw new AppError("invalid", "Invalid import.");
      if (body.action === "step")
        await runImportStep(db, body.id, user.id, (job) =>
          youtubeClient(db, job.user_id, job.account_id),
        );
      else await changeImport(db, user.id, body.id, body.action);
      return Response.json({ ok: true });
    }
    const account = await googleAccount(db, user.id);
    const youtube = youtubeClient(db, user.id, account.id);
    if (body.action === "discover") {
      if (
        body.cursor !== undefined &&
        (typeof body.cursor !== "string" || body.cursor.length > 1024)
      )
        throw new AppError("invalid", "Invalid playlist page.");
      const params: Record<string, string> = {
        part: "snippet,contentDetails,status",
        mine: "true",
        maxResults: "50",
      };
      if (body.cursor) params.pageToken = body.cursor as string;
      const data = await youtube.get("playlists", params);
      await db.transaction(async (tx) => {
        for (const item of data.items) await savePlaylist(tx, user.id, item);
      });
      return Response.json({
        nextCursor: data.nextPageToken || null,
        total: data.pageInfo?.totalResults,
        found: data.items.length,
      });
    }
    if (body.action === "import") {
      if (
        typeof body.playlist !== "string" ||
        !/^[\w-]{10,150}$/.test(body.playlist)
      )
        throw new AppError("invalid", "Choose a valid playlist.");
      const job = await startImport(
        db,
        youtube,
        user.id,
        account.id,
        body.playlist,
      );
      return Response.json({ id: job.id }, { status: 202 });
    }
    throw new AppError("invalid", "Unknown library action.");
  } catch (error) {
    return errorResponse(error);
  }
}
