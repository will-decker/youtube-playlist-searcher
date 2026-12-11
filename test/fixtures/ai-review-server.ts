// Manual browser QA against the real services and embedded PostgreSQL.
// No Google/OpenAI requests, credentials, or production database access.
// Start the production UI on :3000, then: npx tsx test/fixtures/ai-review-server.ts
import { createServer, get } from "node:http";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import type { Database } from "../../server/db";
import {
  aiReviewState,
  startAiReview,
  runAiReviewStep,
  reviewAiSuggestions,
  changeAiReview,
} from "../../server/ai-review";
import { libraryItems } from "../../server/library";
import { saveDecisions } from "../../server/review";
import { framerReviewPurpose } from "../../lib/ai-review";
import type { ReviewProvider } from "../../server/ai-review-provider";
import {
  saveReviewPurpose,
  scanReviewCriteria,
} from "../../server/review-criteria";
import {
  approveChangePlan,
  changePlanAction,
  changePlanState,
  createCopyDraft,
  runChangePlanStep,
} from "../../server/change-plans";
import { YOUTUBE_READ_SCOPE, YOUTUBE_WRITE_SCOPE } from "../../server/auth";
import type { Resource, YouTubeClient } from "../../server/youtube";

async function main() {
  const pg = new PGlite();
  const wrap = (tx: { query: PGlite["query"] }): Database => ({
    query: (sql, params) => tx.query(sql, params),
    transaction: (work) => work(wrap(tx)),
  });
  const db: Database = {
    query: (sql, params) => pg.query(sql, params),
    transaction: (work) =>
      pg.transaction((tx) =>
        work(wrap(tx as unknown as { query: PGlite["query"] })),
      ),
  };
  await pg.exec(
    `CREATE SCHEMA playlist_app; SET search_path=playlist_app,public; CREATE TABLE "user"(id text PRIMARY KEY); CREATE TABLE account(id text PRIMARY KEY,"userId" text NOT NULL,"providerId" text NOT NULL,scope text,"createdAt" timestamptz NOT NULL DEFAULT now()); INSERT INTO "user" VALUES('qa'); INSERT INTO account(id,"userId","providerId",scope) VALUES('qa','qa','google','${YOUTUBE_READ_SCOPE} ${YOUTUBE_WRITE_SCOPE}');`,
  );
  for (const name of [
    "001-library",
    "002-review",
    "003-ai-review",
    "004-review-criteria",
    "005-change-plans",
  ])
    await pg.exec(await readFile(`db/${name}.sql`, "utf8"));
  const playlist = "PL_ai_browser_fixture",
    snapshot = "00000000-0000-4000-8000-000000000001";
  await db.query(
    `INSERT INTO library_playlist(user_id,youtube_id,channel_id,title,privacy,source_item_count,active_import_id,synced_at) VALUES('qa',$1,'qa','Framer UI verification (synthetic)','private',16,$2,now())`,
    [playlist, snapshot],
  );
  await db.query(
    `INSERT INTO import_job(id,user_id,playlist_id,account_id,state,expected_count,imported_count) VALUES($1,'qa',$2,'qa','complete',16,16)`,
    [snapshot, playlist],
  );
  const svgThumb = (label: string, bg: string, accent: string) =>
    `data:image/svg+xml;utf8,${encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="270" viewBox="0 0 480 270"><rect width="480" height="270" fill="${bg}"/><rect x="20" y="20" width="440" height="230" fill="none" stroke="${accent}" stroke-width="4"/><text x="36" y="135" fill="#ffffff" font-family="sans-serif" font-size="26" font-weight="700">${label}</text><text x="36" y="175" fill="${accent}" font-family="monospace" font-size="16">VIDLIST PREVIEW</text></svg>`,
    )}`;
  const titles = [
    "Typography and visual hierarchy fundamentals",
    "How to cook fresh pasta",
    "Access Framer CMS through private collection internals",
    "Protected design reference",
    ...Array.from(
      { length: 12 },
      (_, i) => `Design fundamentals lesson ${i + 1}`,
    ),
  ];
  const palette = [
    ["#111827", "#a3e635"],
    ["#7c2d12", "#fdba74"],
    ["#3b0764", "#c4b5fd"],
    ["#064e3b", "#6ee7b7"],
    ["#1e293b", "#38bdf8"],
  ];
  for (let i = 0; i < titles.length; i++) {
    const [bg, accent] = palette[i % palette.length];
    await db.query(
      `INSERT INTO import_item(import_id,playlist_item_id,video_id,position,etag,title,description,uploader,published_at,added_at,duration,thumbnail,availability) VALUES($1,$2,$3,$4,'fixture',$5,$6,$7,$8,'2026-11-01',$9,$10,'available')`,
      [
        snapshot,
        `qa-${i}`,
        `dQw4w9WgX${String(i).padStart(2, "0")}`,
        i,
        titles[i],
        i === 1
          ? "Step-by-step handmade pasta dough recipe with flour, eggs, and rolling tips."
          : i === 2
            ? "Walkthrough showing older internal Framer CMS collection imports and legacy override props."
            : `Practical breakdown of ${titles[i].toLowerCase()} with real layout examples, spacing ratios, and responsive notes.`,
        i === 1
          ? "Chef Studio"
          : i === 2
            ? "Legacy Framer Tips"
            : "Design Craft",
        i % 3 === 0 ? "2019-04-12" : i % 3 === 1 ? "2023-08-20" : "2025-10-05",
        i % 3 === 0 ? "PT14M20S" : i % 3 === 1 ? "PT6M45S" : "PT28M10S",
        svgThumb(titles[i].slice(0, 26), bg, accent),
      ],
    );
  }
  await saveDecisions(db, "qa", {
    playlist,
    snapshot,
    ids: ["qa-3"],
    decision: "keep",
    revision: 0,
  });
  const provider: ReviewProvider = async (input) => ({
    assessments: input.entries.map((e) => ({
      id: e.id,
      flag:
        e.id === "qa-1"
          ? "off_topic"
          : e.id === "qa-2"
            ? "potentially_outdated"
            : "relevant",
      suggestedDecision:
        e.id === "qa-1" ? "remove" : e.id === "qa-2" ? "later" : "keep",
      confidence: "high",
      explanation:
        e.id === "qa-1"
          ? "Synthetic QA example: cooking is outside the stated website-building purpose."
          : e.id === "qa-2"
            ? "Synthetic QA example: private collection internals may no longer be supported. Verify the method against the linked current Framer documentation."
            : "Synthetic QA example: typography remains useful for current Framer websites despite this older publication date.",
      evidence: [{ field: "title", quote: e.title }],
      referenceIds: e.id === "qa-2" ? ["cms-internals"] : [],
    })),
    inputTokens: 0,
    outputTokens: 0,
  });
  const started = await startAiReview(
    db,
    "qa",
    { playlist, snapshot, purpose: framerReviewPurpose, purposeRevision: 0 },
    "synthetic-qa-no-api",
  );
  await runAiReviewStep(db, "qa", started.id, provider);
  await runAiReviewStep(db, "qa", started.id, provider);
  const cooking = "PL_cooking_browser_fixture",
    cookingSnapshot = "00000000-0000-4000-8000-000000000002";
  await db.query(
    "INSERT INTO library_playlist(user_id,youtube_id,channel_id,title,privacy,source_item_count,active_import_id,synced_at) VALUES('qa',$1,'qa','Cooking (synthetic)','private',3,$2,now())",
    [cooking, cookingSnapshot],
  );
  await db.query(
    "INSERT INTO import_job(id,user_id,playlist_id,account_id,state,expected_count,imported_count) VALUES($1,'qa',$2,'qa','complete',3,3)",
    [cookingSnapshot, cooking],
  );
  await db.query(
    "INSERT INTO import_item(import_id,playlist_item_id,position,etag,title,uploader,availability) VALUES($1,'cook-1',0,'fixture','Bake a loaf of bread','Kitchen','available'),($1,'cook-2',1,'fixture','Simple pasta sauce','Kitchen','available'),($1,'cook-3',2,'fixture','Knife skills','Kitchen','available')",
    [cookingSnapshot],
  );
  const syntheticDestPlaylists = new Map<
    string,
    Array<{ id: string; videoId: string }>
  >();
  let destSeq = 0;
  const syntheticYouTube: YouTubeClient = {
    async get(_resource, params) {
      const items = syntheticDestPlaylists.get(params.playlistId) || [];
      return {
        items: items.map((i) => ({
          id: i.id,
          snippet: { resourceId: { videoId: i.videoId } },
          contentDetails: { videoId: i.videoId },
        })),
      };
    },
    async post(resource, _params, body) {
      if (resource === "playlists") {
        const id = `PL_qa_copy_${++destSeq}`;
        syntheticDestPlaylists.set(id, []);
        return { id, etag: `etag-${destSeq}` } as Resource;
      }
      const snippet = body.snippet as {
        playlistId: string;
        resourceId: { videoId: string };
      };
      const list = syntheticDestPlaylists.get(snippet.playlistId) || [];
      const id = `qa-dest-item-${list.length + 1}`;
      list.push({ id, videoId: snippet.resourceId.videoId });
      syntheticDestPlaylists.set(snippet.playlistId, list);
      return { id } as Resource;
    },
  };
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url || "/", "http://localhost:3001");
      const selectedPlaylist = url.searchParams.get("playlist") || playlist;
      const json = (data: unknown, status = 200) => {
        res.writeHead(status, {
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
        });
        res.end(JSON.stringify(data));
      };
      if (url.pathname === "/api/library")
        return json({
          configured: true,
          user: { name: "Synthetic QA", email: "qa@example.invalid" },
          hasWriteScope: true,
          playlists: [
            {
              youtube_id: playlist,
              title: "Framer UI verification (synthetic)",
              privacy: "private",
              source_item_count: 16,
              saved_count: 16,
              active_import_id: snapshot,
              synced_at: "2026-11-01T00:00:00Z",
            },
            {
              youtube_id: cooking,
              title: "Cooking (synthetic)",
              privacy: "private",
              source_item_count: 3,
              saved_count: 3,
              active_import_id: cookingSnapshot,
              synced_at: "2026-11-03T00:00:00Z",
            },
          ],
          jobs: [],
        });
      if (url.pathname === "/api/library/items")
        return json(
          await libraryItems(
            db,
            "qa",
            selectedPlaylist,
            url.searchParams.get("q") || "",
            Number(url.searchParams.get("page") || 1),
            selectedPlaylist === cooking ? cookingSnapshot : snapshot,
            Object.fromEntries(url.searchParams),
            url.searchParams.get("selection") === "all",
          ),
        );
      if (url.pathname === "/api/library/ai-review" && req.method === "GET")
        return json({
          ...(await aiReviewState(db, "qa", selectedPlaylist, {
            run: url.searchParams.get("run") || undefined,
            filter: url.searchParams.get("filter") || undefined,
            page: Number(url.searchParams.get("page") || 1),
            pageSize: Number(url.searchParams.get("pageSize") || 20),
          })),
          configured: true,
        });
      if (url.pathname === "/api/library/change-plans" && req.method === "GET")
        return json(
          await changePlanState(db, "qa", selectedPlaylist, {
            plan: url.searchParams.get("plan") || undefined,
            status: url.searchParams.get("status") || undefined,
            page: Number(url.searchParams.get("page") || 1),
          }),
        );
      if (
        req.method === "POST" &&
        [
          "/api/library/ai-review",
          "/api/library/review",
          "/api/library/change-plans",
        ].includes(url.pathname)
      ) {
        let raw = "";
        for await (const chunk of req) {
          raw += chunk;
          if (raw.length > 100000) throw Error("QA request too large");
        }
        const body = JSON.parse(raw);
        if (url.pathname === "/api/library/review")
          return json(await saveDecisions(db, "qa", body));
        if (url.pathname === "/api/library/change-plans") {
          if (body.action === "draft")
            return json(await createCopyDraft(db, "qa", body), 201);
          if (body.action === "approve")
            return json(await approveChangePlan(db, "qa", body.plan));
          if (body.action === "step") {
            await runChangePlanStep(db, "qa", body.plan, () => syntheticYouTube);
            return json({ ok: true });
          }
          if (body.action === "resume" || body.action === "cancel") {
            await changePlanAction(db, "qa", body.plan, body.action);
            return json({ ok: true });
          }
          throw Error("Unsupported QA change-plan action");
        }
        if (body.action === "save_purpose")
          return json(await saveReviewPurpose(db, "qa", body));
        if (body.action === "scan_criteria")
          return json(
            await scanReviewCriteria(db, "qa", body, async (input) => ({
              summary: `Synthetic sample: this playlist contains ${input.title} topics. Choose your preferred scope.`,
              proposals: [
                {
                  label: "Practical cooking",
                  purpose:
                    "Keep practical cooking recipes and kitchen techniques. Flag unrelated material; preserve useful older fundamentals.",
                  reason: "A broad reference for daily cooking.",
                },
                {
                  label: "Baking practice",
                  purpose:
                    "Prioritize bread, pastry, and baking methods. Review other cooking topics later and keep useful foundational lessons.",
                  reason: "A focused baking practice collection.",
                },
                {
                  label: "Kitchen skills",
                  purpose:
                    "Keep reusable cooking techniques, knife skills, and explanations of ingredients. Review recipe-only videos separately.",
                  reason: "A collection of transferable kitchen skills.",
                },
              ],
            })),
          );
        if (
          body.action === "approve" ||
          body.action === "dismiss" ||
          body.action === "decide" ||
          body.action === "undo"
        )
          return json(await reviewAiSuggestions(db, "qa", body));
        if (body.action === "start")
          return json(
            await startAiReview(db, "qa", body, "synthetic-qa-no-api"),
          );
        if (body.action === "step")
          await runAiReviewStep(db, "qa", body.run, provider);
        else if (body.action === "resume" || body.action === "cancel")
          await changeAiReview(db, "qa", body.run, body.action);
        else throw Error("Unsupported QA action");
        return json({ ok: true });
      }
      // Only UI/static GETs are proxied. Never forward cookies or API mutations.
      if (
        req.method === "GET" &&
        (url.pathname === "/library" ||
          url.pathname.startsWith("/_next/") ||
          url.pathname === "/favicon.ico")
      ) {
        get("http://127.0.0.1:3000" + url.pathname + url.search, (upstream) => {
          res.writeHead(upstream.statusCode || 502, upstream.headers);
          upstream.pipe(res);
        }).on("error", () =>
          json({ error: "Start the UI on port 3000." }, 502),
        );
        return;
      }
      json({ error: "Unavailable in the isolated QA fixture." }, 404);
    } catch (error) {
      res.writeHead((error as { status?: number }).status || 400, {
        "Content-Type": "application/json",
      });
      res.end(
        JSON.stringify({
          error: error instanceof Error ? error.message : "QA error",
        }),
      );
    }
  });
  server.listen(3001, "127.0.0.1", () =>
    console.log(
      "Synthetic UI QA: http://localhost:3001/library?playlist=PL_ai_browser_fixture",
    ),
  );
  for (const signal of ["SIGINT", "SIGTERM"])
    process.on(signal, () =>
      server.close(() => {
        pg.close().finally(() => process.exit());
      }),
    );
}
main().catch(() => {
  console.error("Synthetic UI fixture failed to start.");
  process.exitCode = 1;
});
