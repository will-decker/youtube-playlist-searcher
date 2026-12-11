import { test, expect, type Page } from "@playwright/test";

const first = "PL_frontend_fixture";
const second = "PL_design_fixture";
function playlists(imported = true) {
  return [
    {
      youtube_id: first,
      title: "Frontend learning",
      privacy: "private",
      source_item_count: 51,
      saved_count: imported ? 51 : 0,
      active_import_id: imported ? "snapshot-a" : null,
      synced_at: imported ? "2026-10-30T00:00:00Z" : null,
    },
    {
      youtube_id: second,
      title: "Design foundations",
      privacy: "public",
      source_item_count: 1,
      saved_count: 1,
      active_import_id: "snapshot-b",
      synced_at: "2026-10-30T00:00:00Z",
    },
  ];
}
function rows(id: string) {
  return Array.from({ length: id === first ? 51 : 1 }, (_, index) => ({
    playlist_item_id: `${id}-${index}`,
    video_id: index < 2 ? "shared-video" : `video-${index}`,
    position: index,
    title:
      id === first ? `Learning video ${index + 1}` : "Color and composition",
    description: "Helpful tutorial walkthrough with key takeaways.",
    uploader: "Independent creator",
    published_at: "2018-01-01T00:00:00Z",
    added_at: "2026-10-01T00:00:00Z",
    availability: index === 2 ? "metadata_unavailable" : "available",
    duration_seconds: index === 2 ? null : 600,
    thumbnail:
      index === 2
        ? null
        : `data:image/svg+xml;utf8,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180"><rect width="320" height="180" fill="#111"/></svg>')}`,
    decision: "unreviewed",
    duplicate_count: id === first && index < 2 ? 2 : 1,
  }));
}
type MockState = {
  configured: boolean;
  user: { name: string; email: string } | null;
  playlists: ReturnType<typeof playlists>;
  jobs: Array<{
    id: string;
    playlist_id: string;
    state: string;
    phase: string;
    expected_count: number;
    imported_count: number;
    verified_count: number;
    error_code: string | null;
    error_message: string | null;
  }>;
};
async function fixture(page: Page, state: MockState) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.route("**/api/library", (route) => route.fulfill({ json: state }));
  await page.route("**/api/library/ai-review?**", (route) =>
    route.fulfill({
      json: {
        configured: false,
        run: null,
        runs: [],
        suggestions: [],
        total: 0,
        page: 1,
        revision: 0,
        snapshot: null,
        criteria: {
          title: "Fixture playlist",
          purpose:
            "Review this playlist for relevance and preserve useful fundamentals.",
          revision: 0,
          saved: false,
        },
        pageSize: 10,
      },
    }),
  );
  await page.route("**/api/library/change-plans?**", (route) =>
    route.fulfill({
      json: {
        hasWriteScope: true,
        quota: { limit: 8000, projectUsed: 0, userUsed: 0, remaining: 8000 },
        plan: null,
        plans: [],
        operations: [],
        totalOperations: 0,
        page: 1,
        pageSize: 25,
        counts: {
          all: 0,
          pending: 0,
          uncertain: 0,
          succeeded: 0,
          failed: 0,
          skipped: 0,
        },
      },
    }),
  );
  await page.route("**/api/library/items?**", async (route) => {
    const params = new URL(route.request().url()).searchParams;
    const id = params.get("playlist")!;
    const found = rows(id).filter((item) =>
      `${item.title} ${item.uploader}`
        .toLowerCase()
        .includes((params.get("q") || "").toLowerCase()),
    );
    const current = Number(params.get("page"));
    await route.fulfill({
      json: {
        items: found.slice((current - 1) * 50, current * 50),
        total: found.length,
        page: current,
        snapshot: id === first ? "snapshot-a" : "snapshot-b",
        revision: 0,
        summary: {
          total: rows(id).length,
          unreviewed: rows(id).length,
          keep: 0,
          later: 0,
          remove: 0,
          unavailable: id === first ? 1 : 0,
          duplicates: id === first ? 2 : 0,
        },
      },
    });
  });
  return errors;
}
const connected = (): MockState => ({
  configured: true,
  user: { name: "Library tester", email: "tester@example.test" },
  playlists: playlists(),
  jobs: [],
});

test("library renders the setup state and links to public search", async ({
  page,
}) => {
  await fixture(page, {
    configured: false,
    user: null,
    playlists: [],
    jobs: [],
  });
  await page.goto("/library");
  await expect(page).toHaveTitle(/Your Library/);
  await expect(
    page.getByRole("heading", { name: "Account connection is being set up" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Use public playlist search" }).click();
  await expect(page).toHaveURL(/\/search$/);
  await expect(page.getByRole("button", { name: "SEARCH NOW" })).toBeVisible();
});

test("saved library supports Focus Triage, Visual Browse cards/table, search and playlist switching", async ({
  page,
}) => {
  const errors = await fixture(page, connected());
  await page.goto("/library");
  await page.getByRole("button", { name: /Frontend learning/ }).click();

  // Opens directly into Focus Triage with first card and quick actions.
  await expect(
    page.getByRole("tab", { name: "Focus Triage", selected: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Learning video 1", exact: true }),
  ).toBeVisible();
  await expect(
    page
      .getByRole("article", { name: /Triage card/ })
      .getByRole("button", { name: /Keep \/ protect/ }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Skip for now →" }).click();
  await expect(
    page.getByRole("link", { name: "Learning video 2", exact: true }),
  ).toBeVisible();

  // Switch to Visual Browse -> Cards default, plus Table toggle & pagination.
  await page.getByRole("tab", { name: "Visual Browse" }).click();
  await expect(
    page.getByRole("button", { name: "Cards", pressed: true }),
  ).toBeVisible();
  await expect(page.getByText("Video metadata unavailable")).toBeVisible();

  await page.getByRole("button", { name: "Table" }).click();
  await expect(page.getByRole("row")).toHaveCount(51);

  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(
    page.getByRole("link", { name: "Learning video 51", exact: true }),
  ).toBeVisible();

  await page.getByRole("button", { name: /Design foundations/ }).click();
  await expect(
    page.getByRole("link", { name: "Color and composition" }),
  ).toBeVisible();

  await page.getByRole("button", { name: /Frontend learning/ }).click();
  await page.getByRole("tab", { name: "Visual Browse" }).click();
  await page.getByRole("button", { name: "Table" }).click();
  await expect(
    page.getByRole("button", { name: "Previous", exact: true }),
  ).toBeDisabled();
  await page.getByLabel("Search all saved entries").fill("video 51");
  await expect(
    page.getByRole("link", { name: "Learning video 51", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("row")).toHaveCount(2);
  expect(errors).toEqual([]);
  await page.screenshot({
    path: "/tmp/playlist-library-desktop.png",
    fullPage: false,
  });
});

test("read-only connection screen initiates Google OAuth", async ({ page }) => {
  const state = connected();
  state.user = null;
  state.playlists = [];
  await fixture(page, state);
  let request: Record<string, unknown> | undefined;
  await page.route("**/api/auth/sign-in/social", async (route) => {
    request = route.request().postDataJSON();
    await route.fulfill({ json: { url: "/library?oauth-handoff=verified" } });
  });
  await page.goto("/library");
  await page.getByRole("button", { name: "Connect with Google" }).click();
  await expect(page).toHaveURL(/oauth-handoff=verified/);
  expect(request?.provider).toBe("google");
  expect(request?.callbackURL).toBe("/library");
});

test("import progresses through verification before showing the snapshot", async ({
  page,
}) => {
  const state = connected();
  state.playlists = playlists(false);
  const errors = await fixture(page, state);
  await page.route("**/api/library/actions", async (route) => {
    const body = route.request().postDataJSON();
    if (body.action === "import")
      state.jobs = [
        {
          id: "fixture-job",
          playlist_id: first,
          state: "queued",
          phase: "import",
          expected_count: 51,
          imported_count: 0,
          verified_count: 0,
          error_code: null,
          error_message: null,
        },
      ];
    if (body.action === "step") {
      const job = state.jobs[0];
      if (job.phase === "import") {
        job.imported_count = 51;
        job.phase = "verify";
      } else {
        job.verified_count = 51;
        job.state = "complete";
        state.playlists = playlists();
      }
    }
    await route.fulfill({ json: { ok: true } });
  });
  await page.goto("/library");
  await page.getByRole("button", { name: /Frontend learning/ }).click();
  await page.getByRole("button", { name: "Import complete playlist" }).click();
  await expect(page.getByText("Verifying membership and order")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Learning video 1", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Refresh import" }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});

test("mobile library remains usable without page-level horizontal overflow", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const errors = await fixture(page, connected());
  await page.goto("/library");
  await page.getByRole("button", { name: /Frontend learning/ }).click();
  await expect(
    page.getByRole("link", { name: "Learning video 1", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: "/tmp/playlist-library-mobile.png",
    fullPage: true,
  });
  expect(errors).toEqual([]);
});

test("public search keeps Load More attached to the loaded playlist after input edits", async ({
  page,
}) => {
  const requests: URL[] = [];
  await page.route("**/api/playlist?**", async (route) => {
    const url = new URL(route.request().url());
    requests.push(url);
    const offset = url.searchParams.has("pageToken") ? 1 : 0;
    await route.fulfill({
      json: {
        items: [
          {
            id: `member-${offset}`,
            snippet: {
              title: `Public tutorial ${offset}`,
              description: "Tutorial",
              channelTitle: "Playlist owner",
              videoOwnerChannelTitle: "Video uploader",
              resourceId: { videoId: `video-${offset}` },
              publishedAt: "2026-01-01T00:00:00Z",
            },
            contentDetails: { videoPublishedAt: "2018-01-01T00:00:00Z" },
          },
        ],
        ...(offset ? {} : { nextPageToken: "page-two" }),
      },
    });
  });
  await page.goto("/search");
  await page
    .getByPlaceholder("Paste YouTube Playlist URL or ID...")
    .fill(first);
  await page.getByRole("button", { name: "SEARCH NOW" }).click();
  await expect(
    page.getByRole("heading", { name: "Public tutorial 0" }),
  ).toBeVisible();
  await page
    .getByPlaceholder("Paste YouTube Playlist URL or ID...")
    .fill(second);
  await page.getByRole("button", { name: "LOAD MORE VIDEOS" }).click();
  await expect(
    page.getByRole("heading", { name: "Public tutorial 1" }),
  ).toBeVisible();
  expect(requests[1].searchParams.get("playlistId")).toBe(first);
  expect(requests[1].searchParams.get("pageToken")).toBe("page-two");
  await expect(page.getByText("Video uploader", { exact: true })).toHaveCount(
    2,
  );
});

test("Apply / Copy tab previews a private playlist copy and runs verified copy flow", async ({
  page,
}) => {
  const state = connected();
  const errors = await fixture(page, state);
  let planState: "none" | "draft" | "queued" | "complete" = "none";

  await page.route("**/api/library/items?**", async (route) => {
    const items = rows(first).map((r, i) => ({
      ...r,
      decision: i < 2 ? "keep" : "unreviewed",
    }));
    await route.fulfill({
      json: {
        items,
        total: items.length,
        page: 1,
        pageSize: 50,
        snapshot: "snapshot-a",
        revision: 2,
        summary: {
          total: items.length,
          unreviewed: items.length - 2,
          keep: 2,
          later: 0,
          remove: 0,
          unavailable: 1,
          duplicates: 2,
        },
      },
    });
  });

  await page.route("**/api/library/change-plans**", async (route) => {
    if (route.request().method() === "POST") {
      const body = route.request().postDataJSON();
      if (body.action === "draft") {
        planState = "draft";
        return route.fulfill({
          status: 201,
          json: { id: "plan-1", totalItems: 2, skippedItems: 0, estimatedQuota: 151 },
        });
      }
      if (body.action === "approve") {
        planState = "queued";
        return route.fulfill({ json: { id: "plan-1", state: "queued" } });
      }
      if (body.action === "step") {
        planState = "complete";
        return route.fulfill({ json: { ok: true } });
      }
      return route.fulfill({ json: { ok: true } });
    }
    const basePlan =
      planState === "none"
        ? null
        : {
            id: "plan-1",
            source_playlist_id: first,
            snapshot_id: "snapshot-a",
            kind: "copy_new_playlist",
            state: planState,
            destination_title: "Frontend learning — Cleaned",
            destination_description: "Curated copy created with VidList Pro.",
            destination_privacy: "private",
            destination_playlist_id:
              planState === "complete" ? "PL_new_private_copy" : null,
            estimated_quota: 151,
            quota_used: planState === "complete" ? 151 : 0,
            total_items: 2,
            completed_items: planState === "complete" ? 2 : 0,
            failed_items: 0,
            skipped_items: 0,
            verified_items: planState === "complete" ? 2 : 0,
            error_code: null,
            error_message: null,
            approved_at: planState === "draft" ? null : "2026-12-09T00:00:00Z",
            created_at: "2026-12-09T00:00:00Z",
            updated_at: "2026-12-09T00:00:00Z",
            completed_at: planState === "complete" ? "2026-12-09T00:01:00Z" : null,
          };
    const ops =
      planState === "none"
        ? []
        : [0, 1].map((seq) => ({
            seq,
            source_playlist_item_id: `${first}-${seq}`,
            video_id: "shared-video",
            title: `Learning video ${seq + 1}`,
            position: seq,
            source_decision: "keep",
            status: planState === "complete" ? "succeeded" : "pending",
            destination_playlist_item_id:
              planState === "complete" ? `dest-${seq}` : null,
            verified: planState === "complete",
            attempts: planState === "complete" ? 1 : 0,
            error_code: null,
            error_message: null,
            uploader: "Independent creator",
            duration_seconds: 600,
          }));
    await route.fulfill({
      json: {
        hasWriteScope: true,
        quota: { limit: 8000, projectUsed: 0, userUsed: 0, remaining: 8000 },
        plan: basePlan,
        plans: basePlan ? [basePlan] : [],
        operations: ops,
        totalOperations: ops.length,
        page: 1,
        pageSize: 25,
        counts: {
          all: ops.length,
          pending: planState === "complete" ? 0 : ops.length,
          uncertain: 0,
          succeeded: planState === "complete" ? ops.length : 0,
          failed: 0,
          skipped: 0,
        },
      },
    });
  });

  await page.goto("/library");
  await page.getByRole("button", { name: /Frontend learning/ }).click();
  await page.getByRole("tab", { name: /Apply \/ Copy/ }).click();
  await expect(
    page.getByRole("heading", {
      name: /1\. Choose videos to copy into a new playlist/,
    }),
  ).toBeVisible();
  await page.getByRole("button", { name: /Preview copy plan/ }).click();
  await expect(page.getByText("Preview draft · no writes yet")).toBeVisible();
  await page.getByRole("button", { name: /Approve & create private playlist/ }).click();
  await page.getByRole("button", { name: /Yes, create & copy now/ }).click();
  await expect(page.getByText("Complete & verified")).toBeVisible();
  await expect(
    page.getByRole("link", { name: /Open new playlist on YouTube/ }),
  ).toHaveAttribute(
    "href",
    "https://www.youtube.com/playlist?list=PL_new_private_copy",
  );
  expect(errors).toEqual([]);
});
