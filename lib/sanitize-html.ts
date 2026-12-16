// Strict allowlist HTML sanitizer for Harbor-authored SEO articles & landing pages.
// Strips all active content (<script>, <iframe>, <object>, <embed>, <style>, <form>,
// <svg>, <math>, inline event handlers, and javascript:/data:/vbscript: URLs).

const STRIP_WITH_CONTENT_TAGS = [
  "script",
  "iframe",
  "object",
  "embed",
  "style",
  "form",
  "noscript",
  "template",
  "svg",
  "math",
  "head",
  "title",
  "textarea",
  "select",
  "option",
  "button",
  "input",
  "applet",
  "frameset",
  "frame",
  "base",
  "meta",
  "link",
];

const VOID_TAGS = new Set(["br", "hr", "img"]);

const ALLOWED_TAGS = new Set([
  "h1",
  "h2",
  "h3",
  "h4",
  "h5",
  "h6",
  "p",
  "br",
  "hr",
  "ul",
  "ol",
  "li",
  "blockquote",
  "pre",
  "code",
  "strong",
  "b",
  "em",
  "i",
  "u",
  "s",
  "del",
  "ins",
  "mark",
  "small",
  "sub",
  "sup",
  "a",
  "img",
  "figure",
  "figcaption",
  "table",
  "thead",
  "tbody",
  "tfoot",
  "tr",
  "th",
  "td",
  "caption",
  "dl",
  "dt",
  "dd",
  "section",
  "article",
  "div",
  "span",
  "details",
  "summary",
  "abbr",
  "cite",
  "time",
  "kbd",
]);

const GLOBAL_ALLOWED_ATTRS = new Set(["id", "title", "lang", "dir"]);

const TAG_ALLOWED_ATTRS: Record<string, Set<string>> = {
  a: new Set(["href", "target", "rel"]),
  img: new Set(["src", "alt", "width", "height", "loading"]),
  th: new Set(["colspan", "rowspan", "scope"]),
  td: new Set(["colspan", "rowspan"]),
  ol: new Set(["start", "type"]),
  time: new Set(["datetime"]),
  details: new Set(["open"]),
  code: new Set(["class"]),
};

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  colon: ":",
  tab: "\t",
  newline: "\n",
};

function decodeHtmlEntities(input: string): string {
  return input.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z]+);?/g, (match, entity: string) => {
    if (entity.startsWith("#x") || entity.startsWith("#X")) {
      const code = Number.parseInt(entity.slice(2), 16);
      if (Number.isFinite(code) && code > 0 && code <= 0x10ffff) {
        return String.fromCodePoint(code);
      }
      return "";
    }
    if (entity.startsWith("#")) {
      const code = Number.parseInt(entity.slice(1), 10);
      if (Number.isFinite(code) && code > 0 && code <= 0x10ffff) {
        return String.fromCodePoint(code);
      }
      return "";
    }
    const lower = entity.toLowerCase();
    return Object.prototype.hasOwnProperty.call(NAMED_ENTITIES, lower)
      ? NAMED_ENTITIES[lower]
      : match;
  });
}

function escapeAttrValue(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function isSafeUrl(rawUrl: string, kind: "href" | "src"): boolean {
  const decoded = decodeHtmlEntities(rawUrl);
  // Strip ASCII control chars, null bytes, and leading/trailing whitespace used to evade scheme checks.
  const normalized = decoded.replace(/[\u0000-\u0020\u007f]+/g, "").trim();
  if (!normalized) return false;

  const lower = normalized.toLowerCase();

  // Explicitly block dangerous schemes regardless of casing/entities/control chars.
  if (
    lower.startsWith("javascript:") ||
    lower.startsWith("vbscript:") ||
    lower.startsWith("data:") ||
    lower.startsWith("blob:") ||
    lower.startsWith("file:")
  ) {
    return false;
  }

  // Allow root-relative URLs (but not protocol-relative //evil.com).
  if (normalized.startsWith("/") && !normalized.startsWith("//")) {
    return true;
  }

  // Allow in-page hash anchors for href only.
  if (kind === "href" && normalized.startsWith("#")) {
    return true;
  }

  // Allow explicit safe protocols.
  if (lower.startsWith("https://") || lower.startsWith("http://")) {
    return true;
  }
  if (kind === "href" && lower.startsWith("mailto:")) {
    return true;
  }

  // Reject any other explicit scheme (anything with `:` before `/`, `?`, `#`).
  const schemeBoundary = normalized.search(/[/?#]/);
  const colonIndex = normalized.indexOf(":");
  if (colonIndex !== -1 && (schemeBoundary === -1 || colonIndex < schemeBoundary)) {
    return false;
  }

  // Reject protocol-relative URLs.
  if (normalized.startsWith("//")) {
    return false;
  }

  // Relative path without scheme (e.g. `tools/youtube-playlist-length-calculator`) is safe for href.
  return kind === "href";
}

function sanitizeAttribute(
  tag: string,
  rawName: string,
  rawValue: string,
): { name: string; value: string } | null {
  const name = rawName.toLowerCase();

  // Never allow inline event handlers or style/srcdoc/formaction attributes.
  if (
    name.startsWith("on") ||
    name === "style" ||
    name === "srcdoc" ||
    name === "formaction" ||
    name === "xlink:href"
  ) {
    return null;
  }

  const tagAllowed = TAG_ALLOWED_ATTRS[tag];
  if (!GLOBAL_ALLOWED_ATTRS.has(name) && !(tagAllowed && tagAllowed.has(name))) {
    return null;
  }

  const trimmed = decodeHtmlEntities(rawValue).trim();

  if (name === "href") {
    if (!isSafeUrl(rawValue, "href")) return null;
    return { name, value: trimmed };
  }

  if (name === "src") {
    if (!isSafeUrl(rawValue, "src")) return null;
    return { name, value: trimmed };
  }

  if (name === "target") {
    if (trimmed === "_blank") return { name, value: "_blank" };
    return null;
  }

  if (name === "rel") {
    const allowedRel = trimmed
      .toLowerCase()
      .split(/\s+/)
      .filter((token) =>
        ["noopener", "noreferrer", "nofollow", "ugc", "external"].includes(token),
      );
    if (!allowedRel.length) return null;
    return { name, value: Array.from(new Set(allowedRel)).join(" ") };
  }

  if (name === "width" || name === "height" || name === "colspan" || name === "rowspan" || name === "start") {
    if (!/^[0-9]{1,5}$/.test(trimmed)) return null;
    return { name, value: trimmed };
  }

  if (name === "loading") {
    if (trimmed === "lazy" || trimmed === "eager") return { name, value: trimmed };
    return null;
  }

  if (name === "scope") {
    if (["row", "col", "rowgroup", "colgroup"].includes(trimmed)) {
      return { name, value: trimmed };
    }
    return null;
  }

  if (name === "dir") {
    if (["ltr", "rtl", "auto"].includes(trimmed)) return { name, value: trimmed };
    return null;
  }

  if (name === "id") {
    const cleanId = trimmed.replace(/[^A-Za-z0-9_-]/g, "");
    if (!cleanId) return null;
    return { name, value: cleanId };
  }

  if (name === "class" && tag === "code") {
    const safeLang = trimmed
      .split(/\s+/)
      .find((token) => /^language-[a-z0-9_-]{1,24}$/i.test(token));
    if (!safeLang) return null;
    return { name, value: safeLang.toLowerCase() };
  }

  if (name === "open") {
    return { name, value: "" };
  }

  return { name, value: trimmed };
}

function parseAttributes(attrSource: string): Array<{ name: string; value: string }> {
  const attrs: Array<{ name: string; value: string }> = [];
  const attrPattern =
    /([a-zA-Z][a-zA-Z0-9:_-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

  let match: RegExpExecArray | null;
  while ((match = attrPattern.exec(attrSource)) !== null) {
    const name = match[1];
    const value = match[2] ?? match[3] ?? match[4] ?? "";
    attrs.push({ name, value });
  }
  return attrs;
}

function stripDangerousBlocks(input: string): string {
  let result = input;
  // Repeat until stable so nested constructs like <scr<script>ipt> cannot survive.
  for (let pass = 0; pass < 6; pass += 1) {
    const before = result;
    // Remove HTML comments and CDATA/processing instructions.
    result = result.replace(/<!--[\s\S]*?-->/g, "");
    result = result.replace(/<!\[CDATA\[[\s\S]*?\]\]>/gi, "");
    result = result.replace(/<\?[\s\S]*?\?>/g, "");

    for (const tag of STRIP_WITH_CONTENT_TAGS) {
      // Paired tag with content (case-insensitive, tolerant of whitespace before >).
      const paired = new RegExp(`<${tag}(?:\\s[^>]*)?>[\\s\\S]*?<\\/${tag}\\s*>`, "gi");
      result = result.replace(paired, "");
      // Self-closing or stray unclosed dangerous tag (strip the tag itself without eating following safe markup).
      const strayOpen = new RegExp(`<${tag}(?:\\s[^>]*)?\\/?>`, "gi");
      result = result.replace(strayOpen, "");
      const strayClose = new RegExp(`<\\/${tag}\\s*>`, "gi");
      result = result.replace(strayClose, "");
    }

    if (result === before) break;
  }
  return result;
}

/**
 * Strictly sanitizes HTML (e.g. from Harbor SEO articles/landing pages) so it is
 * safe to render in the browser with zero XSS vectors.
 */
export function sanitizeHtml(dirty: string): string {
  if (typeof dirty !== "string" || !dirty.trim()) return "";

  const stripped = stripDangerousBlocks(dirty);
  const tagPattern = /<(\/?)([a-zA-Z][a-zA-Z0-9:-]*)([^>]*)>/g;

  const cleaned = stripped.replace(
    tagPattern,
    (_full, slash: string, rawTag: string, rawAttrs: string) => {
      const tag = rawTag.toLowerCase();
      if (!ALLOWED_TAGS.has(tag)) {
        return "";
      }

      if (slash === "/") {
        return VOID_TAGS.has(tag) ? "" : `</${tag}>`;
      }

      const parsed = parseAttributes(rawAttrs);
      const cleanMap = new Map<string, string>();

      for (const attr of parsed) {
        const safe = sanitizeAttribute(tag, attr.name, attr.value);
        if (safe) {
          cleanMap.set(safe.name, safe.value);
        }
      }

      if (tag === "a" && cleanMap.get("target") === "_blank") {
        const href = cleanMap.get("href") || "";
        const isInternal =
          href.startsWith("/") ||
          /^https?:\/\/(www\.)?vidlistpro\.com(\/|$)/i.test(href);
        if (isInternal) {
          cleanMap.delete("target");
          cleanMap.delete("rel");
        } else {
          const existingRel = (cleanMap.get("rel") || "")
            .split(/\s+/)
            .filter(Boolean);
          const relSet = new Set([...existingRel, "noopener", "noreferrer"]);
          cleanMap.set("rel", Array.from(relSet).join(" "));
        }
      }

      if (tag === "img") {
        if (!cleanMap.has("src")) {
          return "";
        }
        if (!cleanMap.has("loading")) {
          cleanMap.set("loading", "lazy");
        }
        if (!cleanMap.has("alt")) {
          cleanMap.set("alt", "");
        }
      }

      const renderedAttrs = Array.from(cleanMap.entries())
        .map(([k, v]) => (k === "open" ? "open" : `${k}="${escapeAttrValue(v)}"`))
        .join(" ");

      if (VOID_TAGS.has(tag)) {
        return renderedAttrs ? `<${tag} ${renderedAttrs} />` : `<${tag} />`;
      }

      return renderedAttrs ? `<${tag} ${renderedAttrs}>` : `<${tag}>`;
    },
  );

  // Neutralize any stray unclosed `<script` or similar broken opening tag fragments.
  return cleaned.replace(/<(script|iframe|object|embed|style|form)\b/gi, "&lt;$1").trim();
}

export function stripLeadingH1(html: string): string {
  if (typeof html !== "string" || !html) return "";
  return html.replace(/^\s*<h1(?:\s[^>]*)?>[\s\S]*?<\/h1\s*>\s*/i, "").trim();
}

/**
 * Formats already-sanitized editorial HTML (e.g. from Harbor SEO) for clean
 * Direction A rendering: strips duplicate leading <h1> and upgrades Harbor's
 * bare "Did You Know?" nested <div> blocks into styled <blockquote> callouts.
 */
export function formatEditorialHtml(sanitizedHtml: string): string {
  if (typeof sanitizedHtml !== "string" || !sanitizedHtml) return "";

  let output = stripLeadingH1(sanitizedHtml);

  // Convert Harbor's unstyled "Did You Know?" nested <div> blocks into semantic <blockquote> callouts.
  output = output.replace(
    /<div>\s*<div>\s*<div>\s*Did You Know\?\s*<\/div>\s*<\/div>\s*<div>([\s\S]*?)<\/div>\s*<div>([\s\S]*?)<\/div>\s*<\/div>/gi,
    (_full, body: string, source: string) =>
      `<blockquote><p><strong>Did You Know?</strong> ${body.trim()}</p><p>${source.trim()}</p></blockquote>`,
  );

  return output.trim();
}

export function extractPlainText(html: string): string {
  if (typeof html !== "string" || !html) return "";
  return decodeHtmlEntities(
    stripDangerousBlocks(html)
      .replace(/<[^>]+>/g, " ")
      .replace(/\s+/g, " ")
      .trim(),
  );
}

export function extractMetaDescription(html: string, maxLength = 160): string {
  const plain = extractPlainText(stripLeadingH1(html));
  if (!plain) return "";
  if (plain.length <= maxLength) return plain;
  const slice = plain.slice(0, maxLength - 1);
  const lastSpace = slice.lastIndexOf(" ");
  const cut = lastSpace > Math.floor(maxLength * 0.6) ? slice.slice(0, lastSpace) : slice;
  return `${cut.trimEnd()}…`;
}

export function countWords(html: string): number {
  const plain = extractPlainText(html);
  if (!plain) return 0;
  return plain.split(/\s+/).filter(Boolean).length;
}

/**
 * Extracts the first safe image (`src` and `alt`) from sanitized or raw editorial HTML
 * for use as a guide listing thumbnail and OpenGraph / JSON-LD cover image.
 */
export function extractLeadImage(html: string): { src: string; alt: string } | null {
  if (typeof html !== "string" || !html) return null;
  const imgPattern = /<img\b([^>]*)>/gi;
  let match: RegExpExecArray | null;
  while ((match = imgPattern.exec(html)) !== null) {
    const attrs = parseAttributes(match[1] || "");
    let src = "";
    let alt = "";
    for (const attr of attrs) {
      const name = attr.name.toLowerCase();
      if (name === "src") src = decodeHtmlEntities(attr.value).trim();
      if (name === "alt") alt = decodeHtmlEntities(attr.value).trim();
    }
    if (src && isSafeUrl(src, "src")) {
      return { src, alt };
    }
  }
  return null;
}

/**
 * Serializes JSON-LD safely for embedding inside `<script type="application/ld+json">`.
 */
export function safeJsonLd(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}
