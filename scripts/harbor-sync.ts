import { loadEnvConfig } from "@next/env";
import { database, getPool } from "../server/db";
import {
  createHarborClient,
  extractSeoPageFromHarborJob,
  upsertSeoPage,
  type HarborJob,
} from "../server/harbor";

function printUsage() {
  console.log(`Usage: npx tsx scripts/harbor-sync.ts <command> [args]

Commands:
  account              Show Harbor account details
  sites                List configured Harbor sites
  research <siteId>    Start keyword/topic research for a site (or pass --status <researchId>)
  sync                 Pull completed Harbor articles and landing pages into Postgres seo_page

Environment:
  HARBOR_API_KEY       Required Harbor API key (never committed)
  HARBOR_API_BASE_URL  Optional override (default: https://outgoing-oyster-428.convex.site/v1)
  DATABASE_URL         Required for "sync" command`);
}

async function fetchAllPages(
  fetcher: (cursor?: string) => Promise<{ items: HarborJob[]; cursor?: string | null; has_more?: boolean }>,
): Promise<HarborJob[]> {
  const all: HarborJob[] = [];
  const seenCursors = new Set<string>();
  let cursor: string | undefined;

  for (let page = 0; page < 50; page += 1) {
    const res = await fetcher(cursor);
    all.push(...res.items);
    const nextCursor = res.cursor || undefined;
    if (!nextCursor || !res.has_more || seenCursors.has(nextCursor)) {
      break;
    }
    seenCursors.add(nextCursor);
    cursor = nextCursor;
  }

  return all;
}

async function runSync() {
  const client = createHarborClient();
  const db = database();

  const [articles, landingPages] = await Promise.all([
    fetchAllPages((cursor) => client.listArticles({ limit: 50, cursor })),
    fetchAllPages((cursor) => client.listLandingPages({ limit: 50, cursor })),
  ]);

  const normalizedArticles = articles.map((job) => ({
    ...job,
    type: job.type || ("article" as const),
  }));
  const normalizedLandingPages = landingPages.map((job) => ({
    ...job,
    type: job.type || ("landing_page" as const),
  }));

  const combined = [...normalizedArticles, ...normalizedLandingPages];
  let stored = 0;
  let skipped = 0;

  for (const summaryJob of combined) {
    let job = summaryJob;
    // If list endpoint omitted HTML content on a completed article, hydrate via GET /v1/articles/{id}.
    if (
      job.status === "completed" &&
      job.type === "article" &&
      (!job.content || !job.content.trim()) &&
      job.id
    ) {
      job = { ...(await client.getArticle(job.id)), type: "article" };
    }

    const pageInput = extractSeoPageFromHarborJob(job);
    if (!pageInput) {
      skipped += 1;
      continue;
    }

    const saved = await upsertSeoPage(pageInput, db);
    stored += 1;
    console.log(`[synced] ${saved.kind} /guides/${saved.slug} (${saved.wordCount} words)`);
  }

  console.log(
    `Harbor sync complete: ${stored} stored, ${skipped} skipped (${combined.length} total jobs inspected).`,
  );
}

async function main() {
  loadEnvConfig(process.cwd());
  const [command, arg1, arg2] = process.argv.slice(2);

  if (!command || command === "--help" || command === "-h") {
    printUsage();
    return;
  }

  if (command === "account") {
    const client = createHarborClient();
    const account = await client.getAccount();
    console.log(JSON.stringify(account, null, 2));
    return;
  }

  if (command === "sites") {
    const client = createHarborClient();
    const sites = await client.listSites();
    console.log(JSON.stringify(sites, null, 2));
    return;
  }

  if (command === "research") {
    const client = createHarborClient();
    if (arg1 === "--status" && arg2) {
      const status = await client.getResearch(arg2);
      console.log(JSON.stringify(status, null, 2));
      return;
    }
    if (!arg1) {
      console.error("Missing <siteId>. Example: npx tsx scripts/harbor-sync.ts research <siteId>");
      process.exitCode = 1;
      return;
    }
    const job = await client.startResearch(arg1);
    console.log(JSON.stringify(job, null, 2));
    return;
  }

  if (command === "sync") {
    try {
      await runSync();
    } finally {
      if (process.env.DATABASE_URL) {
        await getPool().end().catch(() => {});
      }
    }
    return;
  }

  console.error(`Unknown command: ${command}`);
  printUsage();
  process.exitCode = 1;
}

main().catch((error) => {
  const message = error instanceof Error ? error.message : "Harbor CLI failed.";
  console.error(`Error: ${message}`);
  process.exitCode = 1;
});
