import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { database, type Database } from "./db";
import { AppError } from "./errors";
import {
  countWords,
  extractLeadImage,
  extractMetaDescription,
  sanitizeHtml,
} from "../lib/sanitize-html";

export const DEFAULT_HARBOR_API_BASE_URL =
  "https://outgoing-oyster-428.convex.site/v1";

export type HarborJobType = "article" | "landing_page" | "rework" | "research";
export type HarborJobStatus = "queued" | "generating" | "completed" | "failed";

export interface HarborJob {
  id: string;
  type: HarborJobType;
  status: HarborJobStatus;
  content?: string | null;
  title?: string | null;
  slug?: string | null;
  meta_description?: string | null;
  word_count?: number | null;
  topics?: unknown;
  error?: string | null;
  published_at?: string | null;
  updated_at?: string | null;
  created_at?: string | null;
}

export interface HarborAccount {
  id?: string;
  email?: string;
  plan?: string;
  credits?: number;
  [key: string]: unknown;
}

export interface HarborSite {
  id: string;
  name?: string;
  url?: string;
  domain?: string;
  [key: string]: unknown;
}

export interface HarborListResponse<T> {
  items: T[];
  cursor?: string | null;
  next_cursor?: string | null;
  has_more?: boolean;
}

export interface CreateSiteInput {
  url: string;
  name?: string;
  description?: string;
  [key: string]: unknown;
}

export interface CreateArticleInput {
  site_id: string;
  keywords: string[] | string;
  user_keywords?: string[];
  content_type?: string;
  content_mode?: string;
  tone?: string;
  instructions?: string;
  words_to_avoid?: string[];
  webhook_url?: string;
}

export interface CreateLandingPageInput {
  site_id: string;
  title: string;
  topic: string;
  page_type?: string;
  notes?: string;
  webhook_url?: string;
}

export type SeoPageKind = "guide" | "landing_page";
export type SeoPageStatus = "draft" | "published";

export interface SeoPage {
  id: string;
  slug: string;
  kind: SeoPageKind;
  title: string;
  metaDescription: string;
  featuredImage: string | null;
  featuredImageAlt: string;
  htmlContent: string;
  wordCount: number;
  source: string;
  status: SeoPageStatus;
  publishedAt: string;
  updatedAt: string;
}

export interface SeoPageSummary {
  id: string;
  slug: string;
  kind: SeoPageKind;
  title: string;
  metaDescription: string;
  featuredImage: string | null;
  featuredImageAlt: string;
  wordCount: number;
  source: string;
  status: SeoPageStatus;
  publishedAt: string;
  updatedAt: string;
}

export interface UpsertSeoPageInput {
  id: string;
  slug?: string;
  kind: SeoPageKind;
  title: string;
  metaDescription?: string;
  htmlContent: string;
  wordCount?: number;
  source?: string;
  status?: SeoPageStatus;
  publishedAt?: string | Date;
}

interface SeoPageRow {
  id: string;
  slug: string;
  kind: SeoPageKind;
  title: string;
  meta_description: string;
  html_content?: string;
  word_count: number;
  source: string;
  status: SeoPageStatus;
  published_at: Date | string;
  updated_at: Date | string;
}

function toIsoString(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString();
}

function mapSummary(row: SeoPageRow): SeoPageSummary {
  const lead = extractLeadImage(row.html_content ?? "");
  return {
    id: row.id,
    slug: row.slug,
    kind: row.kind,
    title: row.title,
    metaDescription: row.meta_description ?? "",
    featuredImage: lead?.src ?? null,
    featuredImageAlt: lead?.alt ?? "",
    wordCount: Number(row.word_count ?? 0),
    source: row.source ?? "harbor",
    status: row.status,
    publishedAt: toIsoString(row.published_at),
    updatedAt: toIsoString(row.updated_at),
  };
}

function mapPage(row: SeoPageRow): SeoPage {
  return {
    ...mapSummary(row),
    htmlContent: row.html_content ?? "",
  };
}

/**
 * Computes Harbor's HMAC-SHA256 webhook secret from the raw API key:
 * secret = sha256_hex(HARBOR_API_KEY)
 */
export function deriveHarborWebhookSecret(apiKey: string): string {
  return createHash("sha256").update(apiKey, "utf8").digest("hex");
}

/**
 * Computes the expected `X-Harbor-Signature` header value (`sha256=<hex_hmac>`).
 */
export function signHarborPayload(
  rawBody: string | Buffer,
  apiKey: string,
): string {
  const secret = deriveHarborWebhookSecret(apiKey);
  const digest = createHmac("sha256", secret).update(rawBody).digest("hex");
  return `sha256=${digest}`;
}

/**
 * Verifies Harbor's `X-Harbor-Signature: sha256=<hex_hmac>` header against
 * the exact raw request body using `crypto.timingSafeEqual`.
 */
export function verifyHarborSignature(
  rawBody: string | Buffer,
  signatureHeader: string | null | undefined,
  apiKey: string | null | undefined,
): boolean {
  if (!apiKey || !signatureHeader) return false;
  const trimmed = signatureHeader.trim();
  if (!trimmed.startsWith("sha256=")) return false;

  const providedHex = trimmed.slice("sha256=".length).trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(providedHex)) return false;

  const secret = deriveHarborWebhookSecret(apiKey);
  const expectedHex = createHmac("sha256", secret).update(rawBody).digest("hex");

  const providedBuf = Buffer.from(providedHex, "hex");
  const expectedBuf = Buffer.from(expectedHex, "hex");

  if (providedBuf.length !== expectedBuf.length) return false;
  return timingSafeEqual(providedBuf, expectedBuf);
}

/**
 * Converts an article/page title into a clean URL-safe slug.
 */
export function slugifyTitle(title: string, fallback = "guide"): string {
  const normalized = (title || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .replace(/-{2,}/g, "-");

  let slug = normalized;
  if (slug.length > 96) {
    const cut = slug.slice(0, 96);
    const lastDash = cut.lastIndexOf("-");
    slug = (lastDash > 48 ? cut.slice(0, lastDash) : cut).replace(/-+$/g, "");
  }

  if (slug) return slug;

  const cleanFallback = (fallback || "guide")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return cleanFallback || "guide";
}

export function extractSeoPageFromHarborJob(
  job: HarborJob,
): UpsertSeoPageInput | null {
  if (!job || typeof job !== "object") return null;
  if (job.status !== "completed") return null;
  if (job.type !== "article" && job.type !== "landing_page") return null;

  const id = typeof job.id === "string" ? job.id.trim() : "";
  const title = typeof job.title === "string" ? job.title.trim() : "";
  const content = typeof job.content === "string" ? job.content : "";
  if (!id || !title || !content.trim()) return null;

  const kind: SeoPageKind = job.type === "landing_page" ? "landing_page" : "guide";
  const sanitized = sanitizeHtml(content);
  if (!sanitized) return null;

  const slug =
    typeof job.slug === "string" && job.slug.trim()
      ? slugifyTitle(job.slug, id)
      : slugifyTitle(title, id);

  const metaDescription =
    typeof job.meta_description === "string" && job.meta_description.trim()
      ? job.meta_description.trim().slice(0, 220)
      : extractMetaDescription(sanitized, 160);

  const computedWordCount =
    typeof job.word_count === "number" && Number.isFinite(job.word_count) && job.word_count > 0
      ? Math.round(job.word_count)
      : countWords(sanitized);

  return {
    id,
    slug,
    kind,
    title,
    metaDescription,
    htmlContent: sanitized,
    wordCount: computedWordCount,
    source: "harbor",
    status: "published",
    publishedAt: job.published_at || job.updated_at || undefined,
  };
}

function isUniqueSlugViolation(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const pgErr = error as { code?: string; constraint?: string; message?: string };
  return (
    pgErr.code === "23505" &&
    (pgErr.constraint === "seo_page_slug_key" ||
      String(pgErr.message || "").includes("seo_page_slug"))
  );
}

function isRecoverableReadError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  if (error instanceof AppError && error.code === "setup") return true;
  const pgErr = error as { code?: string };
  // 42P01 = undefined_table, 3F000 = invalid_schema_name, 28P01/08xxx = connection/auth unavailable during static build
  if (
    pgErr.code === "42P01" ||
    pgErr.code === "3F000" ||
    pgErr.code?.startsWith("08")
  ) {
    return true;
  }
  return false;
}

/**
 * Inserts or updates a sanitized SEO page in `playlist_app.seo_page`.
 * Always sanitizes `htmlContent` before writing to Postgres as defense-in-depth.
 */
export async function upsertSeoPage(
  input: UpsertSeoPageInput,
  db?: Database,
): Promise<SeoPage> {
  const conn = db ?? database();
  const id = input.id.trim();
  const title = input.title.trim();
  if (!id || !title) {
    throw new AppError("validation", "SEO page requires a non-empty id and title.", 400);
  }

  const sanitizedHtml = sanitizeHtml(input.htmlContent);
  const baseSlug = slugifyTitle(input.slug || title, id);
  const metaDescription =
    input.metaDescription?.trim() || extractMetaDescription(sanitizedHtml, 160);
  const wordCount =
    typeof input.wordCount === "number" && input.wordCount > 0
      ? Math.round(input.wordCount)
      : countWords(sanitizedHtml);
  const source = input.source?.trim() || "harbor";
  const status: SeoPageStatus = input.status === "draft" ? "draft" : "published";
  const publishedAt = input.publishedAt ? new Date(input.publishedAt) : new Date();

  const sql = `
    INSERT INTO seo_page (
      id, slug, kind, title, meta_description, html_content,
      word_count, source, status, published_at, updated_at
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, now())
    ON CONFLICT (id) DO UPDATE SET
      slug = EXCLUDED.slug,
      kind = EXCLUDED.kind,
      title = EXCLUDED.title,
      meta_description = EXCLUDED.meta_description,
      html_content = EXCLUDED.html_content,
      word_count = EXCLUDED.word_count,
      source = EXCLUDED.source,
      status = EXCLUDED.status,
      updated_at = now()
    RETURNING
      id, slug, kind, title, meta_description, html_content,
      word_count, source, status, published_at, updated_at
  `;

  try {
    const res = await conn.query<SeoPageRow>(sql, [
      id,
      baseSlug,
      input.kind,
      title,
      metaDescription,
      sanitizedHtml,
      wordCount,
      source,
      status,
      publishedAt,
    ]);
    return mapPage(res.rows[0]);
  } catch (error) {
    if (!isUniqueSlugViolation(error)) throw error;
    const suffix = createHash("sha256").update(id).digest("hex").slice(0, 6);
    const dedupedSlug = `${baseSlug.slice(0, 88)}-${suffix}`;
    const res = await conn.query<SeoPageRow>(sql, [
      id,
      dedupedSlug,
      input.kind,
      title,
      metaDescription,
      sanitizedHtml,
      wordCount,
      source,
      status,
      publishedAt,
    ]);
    return mapPage(res.rows[0]);
  }
}

/**
 * Lists published SEO guides/landing pages from Postgres.
 * Gracefully returns `[]` if DATABASE_URL is not configured or `seo_page` does not exist yet.
 */
export async function listPublishedGuides(
  options: { limit?: number; kind?: SeoPageKind } = {},
  db?: Database,
): Promise<SeoPageSummary[]> {
  if (!db && !process.env.DATABASE_URL) {
    return [];
  }

  const limit = Math.max(1, Math.min(options.limit ?? 100, 500));

  try {
    const conn = db ?? database();
    const params: unknown[] = [];
    const clauses = ["status = 'published'"];

    if (options.kind) {
      params.push(options.kind);
      clauses.push(`kind = $${params.length}`);
    }

    params.push(limit);

    const res = await conn.query<SeoPageRow>(
      `
      SELECT id, slug, kind, title, meta_description, html_content, word_count,
             source, status, published_at, updated_at
      FROM seo_page
      WHERE ${clauses.join(" AND ")}
      ORDER BY published_at DESC, updated_at DESC, id ASC
      LIMIT $${params.length}
      `,
      params,
    );

    return res.rows.map(mapSummary);
  } catch (error) {
    if (isRecoverableReadError(error)) return [];
    // During static prerender/build when DB host is unreachable, fall back cleanly instead of crashing.
    if (!db) return [];
    throw error;
  }
}

/**
 * Fetches a single published SEO guide by slug from Postgres.
 * Gracefully returns `null` if DATABASE_URL is not configured or `seo_page` does not exist yet.
 */
export async function getPublishedGuideBySlug(
  slug: string,
  db?: Database,
): Promise<SeoPage | null> {
  const cleanSlug = (slug || "").trim().toLowerCase();
  if (!cleanSlug) return null;
  if (!db && !process.env.DATABASE_URL) {
    return null;
  }

  try {
    const conn = db ?? database();
    const res = await conn.query<SeoPageRow>(
      `
      SELECT id, slug, kind, title, meta_description, html_content,
             word_count, source, status, published_at, updated_at
      FROM seo_page
      WHERE slug = $1 AND status = 'published'
      LIMIT 1
      `,
      [cleanSlug],
    );
    if (!res.rows.length) return null;
    return mapPage(res.rows[0]);
  } catch (error) {
    if (isRecoverableReadError(error)) return null;
    if (!db) return null;
    throw error;
  }
}

export interface HarborClientOptions {
  apiKey?: string;
  baseUrl?: string;
  fetchImpl?: typeof fetch;
}

export interface HarborClient {
  getAccount(): Promise<HarborAccount>;
  listSites(): Promise<HarborSite[]>;
  createSite(input: CreateSiteInput): Promise<HarborSite>;
  startResearch(siteId: string): Promise<HarborJob>;
  getResearch(id: string): Promise<HarborJob>;
  createArticle(input: CreateArticleInput): Promise<HarborJob>;
  createLandingPage(input: CreateLandingPageInput): Promise<HarborJob>;
  listArticles(params?: { limit?: number; cursor?: string }): Promise<HarborListResponse<HarborJob>>;
  getArticle(id: string): Promise<HarborJob>;
  listLandingPages(params?: { limit?: number; cursor?: string }): Promise<HarborListResponse<HarborJob>>;
}

function normalizeHarborList<T>(payload: unknown): HarborListResponse<T> {
  if (Array.isArray(payload)) {
    return { items: payload as T[], cursor: null, has_more: false };
  }
  if (payload && typeof payload === "object") {
    const obj = payload as Record<string, unknown>;
    const items = Array.isArray(obj.items)
      ? (obj.items as T[])
      : Array.isArray(obj.data)
        ? (obj.data as T[])
        : Array.isArray(obj.articles)
          ? (obj.articles as T[])
          : Array.isArray(obj.landing_pages)
            ? (obj.landing_pages as T[])
            : [];
    const cursor =
      typeof obj.next_cursor === "string"
        ? obj.next_cursor
        : typeof obj.cursor === "string"
          ? obj.cursor
          : null;
    const hasMore =
      typeof obj.has_more === "boolean" ? obj.has_more : Boolean(cursor);
    return { items, cursor, next_cursor: cursor, has_more: hasMore };
  }
  return { items: [], cursor: null, has_more: false };
}

export function createHarborClient(options: HarborClientOptions = {}): HarborClient {
  const apiKey = options.apiKey ?? process.env.HARBOR_API_KEY;
  const rawBaseUrl =
    options.baseUrl ??
    process.env.HARBOR_API_BASE_URL ??
    DEFAULT_HARBOR_API_BASE_URL;
  const baseUrl = rawBaseUrl.replace(/\/+$/, "");
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;

  if (!apiKey) {
    throw new AppError(
      "setup",
      "HARBOR_API_KEY is not configured. Set HARBOR_API_KEY in your environment.",
      503,
    );
  }

  async function request<T>(
    method: "GET" | "POST",
    path: string,
    body?: unknown,
  ): Promise<T> {
    const cleanPath = path.startsWith("/") ? path : `/${path}`;
    const url = `${baseUrl}${cleanPath}`;
    const headers: Record<string, string> = {
      Authorization: `Bearer ${apiKey}`,
      Accept: "application/json",
    };
    if (body !== undefined) {
      headers["Content-Type"] = "application/json";
    }

    const response = await fetchImpl(url, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });

    const text = await response.text();
    let parsed: unknown = null;
    if (text) {
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = { raw: text };
      }
    }

    if (!response.ok) {
      const errObj =
        parsed && typeof parsed === "object"
          ? (parsed as Record<string, unknown>)
          : null;
      const detail =
        (typeof errObj?.error === "string" && errObj.error) ||
        (typeof errObj?.message === "string" && errObj.message) ||
        `Harbor API returned HTTP ${response.status}`;
      throw new AppError("upstream", detail, response.status >= 500 ? 502 : response.status);
    }

    return parsed as T;
  }

  function withQuery(path: string, params?: { limit?: number; cursor?: string }): string {
    const search = new URLSearchParams();
    if (params?.limit !== undefined) search.set("limit", String(params.limit));
    if (params?.cursor) search.set("cursor", params.cursor);
    const qs = search.toString();
    return qs ? `${path}?${qs}` : path;
  }

  return {
    getAccount: () => request<HarborAccount>("GET", "/account"),
    async listSites() {
      const payload = await request<unknown>("GET", "/sites");
      if (Array.isArray(payload)) return payload as HarborSite[];
      if (payload && typeof payload === "object") {
        const obj = payload as Record<string, unknown>;
        if (Array.isArray(obj.sites)) return obj.sites as HarborSite[];
        if (Array.isArray(obj.items)) return obj.items as HarborSite[];
        if (Array.isArray(obj.data)) return obj.data as HarborSite[];
      }
      return [];
    },
    createSite: (input) => request<HarborSite>("POST", "/sites", input),
    startResearch: (siteId) =>
      request<HarborJob>("POST", "/research", { site_id: siteId }),
    getResearch: (id) =>
      request<HarborJob>("GET", `/research/${encodeURIComponent(id)}`),
    createArticle: (input) => request<HarborJob>("POST", "/articles", input),
    createLandingPage: (input) =>
      request<HarborJob>("POST", "/landing-pages", input),
    async listArticles(params) {
      const payload = await request<unknown>("GET", withQuery("/articles", params));
      return normalizeHarborList<HarborJob>(payload);
    },
    getArticle: (id) =>
      request<HarborJob>("GET", `/articles/${encodeURIComponent(id)}`),
    async listLandingPages(params) {
      const payload = await request<unknown>(
        "GET",
        withQuery("/landing-pages", params),
      );
      return normalizeHarborList<HarborJob>(payload);
    },
  };
}

export interface HarborWebhookDeps {
  getApiKey?: () => string | undefined;
  getDb?: () => Database;
}

/**
 * Factory for the Harbor webhook POST handler. Kept in server/harbor.ts so
 * app/api/webhooks/harbor/route.ts only exports valid Next.js Route Handler symbols.
 */
const MAX_WEBHOOK_BODY_BYTES = 2 * 1024 * 1024;

export function createHarborWebhookHandler(deps: HarborWebhookDeps = {}) {
  const getApiKey = deps.getApiKey ?? (() => process.env.HARBOR_API_KEY);
  const getDb = deps.getDb ?? (() => database());

  return async function handleHarborWebhook(request: Request): Promise<Response> {
    const apiKey = getApiKey()?.trim();
    if (!apiKey) {
      return Response.json(
        { error: "Harbor webhook is not configured." },
        { status: 503 },
      );
    }

    const declaredLength = Number(request.headers.get("content-length") || "0");
    if (Number.isFinite(declaredLength) && declaredLength > MAX_WEBHOOK_BODY_BYTES) {
      return Response.json(
        { error: "Webhook payload exceeds size limit." },
        { status: 413 },
      );
    }

    const rawBody = await request.text();
    if (Buffer.byteLength(rawBody, "utf8") > MAX_WEBHOOK_BODY_BYTES) {
      return Response.json(
        { error: "Webhook payload exceeds size limit." },
        { status: 413 },
      );
    }

    const signature = request.headers.get("x-harbor-signature");

    if (!verifyHarborSignature(rawBody, signature, apiKey)) {
      return Response.json(
        { error: "Invalid or missing X-Harbor-Signature." },
        { status: 401 },
      );
    }

    let payload: unknown;
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return Response.json(
        { error: "Malformed JSON webhook body." },
        { status: 400 },
      );
    }

    if (!payload || typeof payload !== "object") {
      return Response.json(
        { error: "Webhook payload must be a JSON object." },
        { status: 400 },
      );
    }

    const job = payload as HarborJob;

    if (
      job.status !== "completed" ||
      (job.type !== "article" && job.type !== "landing_page")
    ) {
      return Response.json(
        {
          received: true,
          action: "ignored",
          id: typeof job.id === "string" ? job.id : null,
          type: job.type ?? null,
          status: job.status ?? null,
        },
        { status: 200 },
      );
    }

    const pageInput = extractSeoPageFromHarborJob({
      ...job,
      content: typeof job.content === "string" ? sanitizeHtml(job.content) : "",
    });

    if (!pageInput) {
      return Response.json(
        {
          received: true,
          action: "ignored",
          reason: "empty_or_incomplete_content",
          id: typeof job.id === "string" ? job.id : null,
        },
        { status: 200 },
      );
    }

    const saved = await upsertSeoPage(pageInput, getDb());

    return Response.json(
      {
        received: true,
        action: "stored",
        id: saved.id,
        slug: saved.slug,
        kind: saved.kind,
        wordCount: saved.wordCount,
      },
      { status: 200 },
    );
  };
}

