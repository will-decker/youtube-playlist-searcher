import { test, expect, type Page } from "@playwright/test";

function attachErrorListeners(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  return errors;
}

async function expectNoHorizontalOverflow(page: Page) {
  const noOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth,
  );
  expect(noOverflow).toBe(true);
}

test("homepage renders Direction A layout, validates waitlist, and submits via mocked API", async ({
  page,
}) => {
  const errors = attachErrorListeners(page);
  let waitlistCalls = 0;

  await page.route("**/api/waitlist", async (route) => {
    waitlistCalls += 1;
    const body = route.request().postDataJSON() as { email?: string };
    await route.fulfill({
      status: 201,
      json: {
        ok: true,
        alreadyRegistered: false,
        message: "You are on the early access list.",
        signup: {
          id: "00000000-0000-4000-8000-000000000001",
          email: (body.email || "").trim().toLowerCase(),
          createdAt: "2026-12-10T00:00:00Z",
        },
      },
    });
  });

  const response = await page.goto("/");
  expect(response?.status()).toBe(200);
  await expect(page).toHaveTitle(/VidList Pro/);
  await expect(
    page.getByRole("heading", {
      name: /Tame 600-video YouTube playlists in minutes\./,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Try Free Playlist Search" }).first(),
  ).toHaveAttribute("href", "/search");

  // Client-side waitlist validation rejects invalid email without hitting /api/waitlist.
  await page.getByLabel("Email address").fill("not-an-email");
  await page.getByRole("button", { name: "Join Early Access" }).click();
  await expect(page.locator("#waitlist-error")).toContainText(
    "Please enter a valid email address.",
  );
  expect(waitlistCalls).toBe(0);

  // Valid submission calls mocked /api/waitlist and shows confirmation.
  await page.getByLabel("Email address").fill("curator@vidlistpro.test");
  await page.getByRole("button", { name: "Join Early Access" }).click();
  await expect(
    page.getByRole("heading", { name: "You are on the early access list." }),
  ).toBeVisible();
  expect(waitlistCalls).toBe(1);

  await expectNoHorizontalOverflow(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await expectNoHorizontalOverflow(page);
  expect(errors).toEqual([]);
});

test("public /search renders controls and validates invalid playlist input without live API calls", async ({
  page,
}) => {
  const errors = attachErrorListeners(page);
  let playlistCalls = 0;

  await page.route("**/api/playlist**", async (route) => {
    playlistCalls += 1;
    await route.abort();
  });

  const response = await page.goto("/search");
  expect(response?.status()).toBe(200);
  await expect(
    page.getByRole("heading", {
      name: /Search, Audit & Export Any YouTube Playlist/,
    }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "SEARCH NOW" })).toBeVisible();

  // Submitting empty input surfaces validation error without calling /api/playlist.
  await page.getByRole("button", { name: "SEARCH NOW" }).click();
  await expect(page.locator("main [role='alert']")).toContainText(
    "Paste a YouTube playlist URL or playlist ID.",
  );
  expect(playlistCalls).toBe(0);

  await expectNoHorizontalOverflow(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await expectNoHorizontalOverflow(page);
  expect(errors).toEqual([]);
});

test("/tools directory renders all 7 free tool links cleanly without overflow", async ({
  page,
}) => {
  const errors = attachErrorListeners(page);

  const response = await page.goto("/tools");
  expect(response?.status()).toBe(200);
  await expect(
    page.getByRole("heading", { name: "Free YouTube Playlist Tools" }),
  ).toBeVisible();

  const expectedSlugs = [
    "/tools/youtube-playlist-length-calculator",
    "/tools/find-duplicate-youtube-playlist-videos",
    "/tools/find-deleted-youtube-playlist-videos",
    "/tools/sort-youtube-playlist-by-duration",
    "/tools/export-youtube-playlist-to-csv",
    "/tools/search-youtube-playlist-by-keyword",
    "/tools/pockettube-alternative-playlist-cleanup",
  ];
  for (const href of expectedSlugs) {
    await expect(page.locator(`a[href="${href}"]`).first()).toBeVisible();
  }

  await expectNoHorizontalOverflow(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await expectNoHorizontalOverflow(page);
  expect(errors).toEqual([]);
});

test("/tools/youtube-playlist-length-calculator calculates durations and handles 429 rate limits", async ({
  page,
}) => {
  const errors = attachErrorListeners(page);
  let mode: "ok" | "rate_limit" = "ok";

  await page.route("**/api/playlist?**", async (route) => {
    if (mode === "rate_limit") {
      await route.fulfill({
        status: 429,
        headers: { "Retry-After": "42" },
        json: {
          error:
            "Too many playlist requests. Please wait a moment and try again.",
        },
      });
      return;
    }

    await route.fulfill({
      status: 200,
      json: {
        pageInfo: { totalResults: 2 },
        items: [
          {
            id: "member-1",
            durationSeconds: 3600,
            snippet: {
              title: "Broadcast Editing Workflow",
              description: "Long deep dive",
              position: 0,
              publishedAt: "2026-01-01T00:00:00Z",
              videoOwnerChannelTitle: "Studio Craft",
              resourceId: { videoId: "vid_1" },
            },
            contentDetails: {
              videoId: "vid_1",
              videoPublishedAt: "2025-11-01T00:00:00Z",
              duration: "PT1H",
            },
            status: { privacyStatus: "public" },
          },
          {
            id: "member-2",
            durationSeconds: 1800,
            snippet: {
              title: "Color Grading Basics",
              description: "Half hour tutorial",
              position: 1,
              publishedAt: "2026-01-02T00:00:00Z",
              videoOwnerChannelTitle: "Studio Craft",
              resourceId: { videoId: "vid_2" },
            },
            contentDetails: {
              videoId: "vid_2",
              videoPublishedAt: "2025-12-01T00:00:00Z",
              duration: "PT30M",
            },
            status: { privacyStatus: "public" },
          },
        ],
      },
    });
  });

  const response = await page.goto("/tools/youtube-playlist-length-calculator");
  expect(response?.status()).toBe(200);
  await expect(
    page.getByRole("heading", { level: 1, name: /Playlist Length Calculator/i }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Calculate Length" }),
  ).toBeVisible();

  // Client-side validation for invalid input.
  await page.getByLabel("Public YouTube Playlist URL or ID").fill("bad!");
  await page.getByRole("button", { name: "Calculate Length" }).click();
  await expect(page.locator("#tool-playlist-error")).toContainText(
    "Playlist IDs can only",
  );

  // Mocked playlist response calculates 1h 30m runtime and playback speed breakdown.
  await page
    .getByLabel("Public YouTube Playlist URL or ID")
    .fill("PL_test_length_12345");
  await page.getByRole("button", { name: "Calculate Length" }).click();
  await expect(
    page.getByRole("heading", { name: "Playback Speed Breakdown" }),
  ).toBeVisible();
  await expect(page.getByText("1h 30m").first()).toBeVisible();
  await expect(page.getByText("Broadcast Editing Workflow")).toBeVisible();

  await expectNoHorizontalOverflow(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await expectNoHorizontalOverflow(page);
  expect(errors).toEqual([]);

  // Mocked 429 rate-limit response surfaces Retry-After clearly.
  mode = "rate_limit";
  await page.getByRole("button", { name: "Calculate Length" }).click();
  await expect(page.locator("#tool-playlist-error")).toContainText(
    "Try again in 42s",
  );
  await expect(page.locator("#tool-playlist-error")).toContainText(
    "rate-limited",
  );
  expect(
    errors.filter((msg) => !/status of 429/i.test(msg)),
  ).toEqual([]);
});

test("/guides renders editorial hub and interactive tools strip cleanly", async ({
  page,
}) => {
  const errors = attachErrorListeners(page);

  const response = await page.goto("/guides");
  expect(response?.status()).toBe(200);
  await expect(
    page.getByRole("heading", { level: 1, name: "YouTube Playlist Guides" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: /INTERACTIVE PLAYLIST TOOLS/i }),
  ).toBeVisible();

  await expectNoHorizontalOverflow(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await expectNoHorizontalOverflow(page);
  expect(errors).toEqual([]);
});

test("/sitemap.xml and /robots.txt return 200 with expected public SEO routes", async ({
  request,
}) => {
  const sitemapRes = await request.get("/sitemap.xml");
  expect(sitemapRes.status()).toBe(200);
  const sitemapXml = await sitemapRes.text();
  expect(sitemapXml).toContain("<urlset");
  expect(sitemapXml).toContain("/search");
  expect(sitemapXml).toContain("/tools");
  expect(sitemapXml).toContain("/tools/youtube-playlist-length-calculator");
  expect(sitemapXml).toContain("/guides");

  const robotsRes = await request.get("/robots.txt");
  expect(robotsRes.status()).toBe(200);
  const robotsTxt = await robotsRes.text();
  expect(robotsTxt).toMatch(/Disallow:\s*\/api\//);
  expect(robotsTxt).toMatch(/Disallow:\s*\/library/);
  expect(robotsTxt).toMatch(/Sitemap:.*\/sitemap\.xml/);
});
