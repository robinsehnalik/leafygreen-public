/**
 * Sanitized Edge Translation & Hardened Contact API Patterns
 *
 * Extracted from leafygreen.cz (Leafy Green)
 * Demonstrates:
 *  1. 3-tier Cloudflare Workers AI + KV edge translation pipeline keyed by SHA-256,
 *     with curated default short-circuiting and bounded isolate memory caching.
 *  2. Strict same-origin Origin/Referer enforcement without JSON header bypasses.
 *  3. Byte-bounded JSON payload parsing (32 KB cap) to protect edge memory.
 *  4. Transient 5xx/429 retry wrapper for transactional email dispatch and HTML escaping.
 */

// ---------------------------------------------------------------------------
// 1. 3-Tier Edge Auto-Translation (Curated Defaults -> Memory -> KV -> Workers AI)
// ---------------------------------------------------------------------------

export interface EdgeKvBinding {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
}

export interface EdgeAiBinding {
  run(
    model: string,
    input: { text: string; source_lang: string; target_lang: string },
  ): Promise<{ translated_text?: string }>;
}

const KV_PREFIX = "tr:cs-en:v1:";
const KV_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days
const AI_MODEL = "@cf/meta/m2m100-1.2b";
const MAX_MEM_CACHE = 400;

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export function createEdgeTranslator(getBindings: () => Promise<{ ai: EdgeAiBinding | null; kv: EdgeKvBinding | null }>) {
  const memCache = new Map<string, string>();

  function setMemCache(key: string, value: string): void {
    if (memCache.size >= MAX_MEM_CACHE) {
      const oldestKey = memCache.keys().next().value;
      if (oldestKey) memCache.delete(oldestKey);
    }
    memCache.set(key, value);
  }

  return async function translateCsToEn(
    sourceText: string,
    curatedSourceDefault?: string,
    curatedTargetDefault?: string,
  ): Promise<string> {
    const clean = sourceText.trim();
    if (!clean) return "";

    // Tier 0: Curated native English short-circuit (0ms, 0 KV/AI operations)
    if (curatedSourceDefault && curatedTargetDefault && clean === curatedSourceDefault.trim()) {
      return curatedTargetDefault;
    }

    const cacheKey = `${KV_PREFIX}${await sha256Hex(clean)}`;

    // Tier 1: Warm Worker isolate memory cache
    const memHit = memCache.get(cacheKey);
    if (memHit) return memHit;

    const { ai, kv } = await getBindings();

    // Tier 2: Cloudflare KV 30-day edge cache
    if (kv) {
      try {
        const kvHit = await kv.get(cacheKey);
        if (kvHit && kvHit.trim().length > 0) {
          setMemCache(cacheKey, kvHit);
          return kvHit;
        }
      } catch {
        // Non-fatal: continue to Workers AI
      }
    }

    // Tier 3: Live Cloudflare Workers AI inference
    if (ai) {
      try {
        const res = await ai.run(AI_MODEL, {
          text: clean,
          source_lang: "czech",
          target_lang: "english",
        });
        const translated = typeof res?.translated_text === "string" ? res.translated_text.trim() : "";
        if (translated.length > 0) {
          setMemCache(cacheKey, translated);
          if (kv) {
            try {
              await kv.put(cacheKey, translated, { expirationTtl: KV_TTL_SECONDS });
            } catch {
              // Non-fatal KV write error
            }
          }
          return translated;
        }
      } catch {
        // Graceful fallback below
      }
    }

    return clean;
  };
}

// ---------------------------------------------------------------------------
// 2. Hardened Contact API Security & Delivery Primitives
// ---------------------------------------------------------------------------

const MAX_BODY_BYTES = 32 * 1024;
const RETRY_DELAY_MS = 250;

/**
 * Requires an explicit matching Origin or Referer header.
 * Rejects requests with missing headers even when Content-Type is application/json.
 */
export function isSameOriginRequest(request: Request, targetUrl: URL): boolean {
  const origin = request.headers.get("origin");
  if (origin) {
    try {
      return new URL(origin).origin === targetUrl.origin;
    } catch {
      return false;
    }
  }

  const referer = request.headers.get("referer");
  if (referer) {
    try {
      return new URL(referer).origin === targetUrl.origin;
    } catch {
      return false;
    }
  }

  return false;
}

export type BoundedParseResult =
  | { status: "ok"; data: Record<string, unknown> }
  | { status: "too_large" }
  | { status: "invalid" };

/**
 * Enforces a hard 32 KB byte ceiling before parsing untrusted JSON payloads.
 */
export async function parseBoundedJsonBody(request: Request): Promise<BoundedParseResult> {
  const declared = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) {
    return { status: "too_large" };
  }

  try {
    const raw = await request.text();
    if (new TextEncoder().encode(raw).byteLength > MAX_BODY_BYTES) {
      return { status: "too_large" };
    }
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed)
      ? { status: "ok", data: parsed as Record<string, unknown> }
      : { status: "invalid" };
  } catch {
    return { status: "invalid" };
  }
}

/**
 * Escapes untrusted lead fields before interpolation into HTML transactional emails.
 */
export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Retries transient upstream email API errors (5xx or 429) once before failing.
 */
export async function sendWithTransientRetry<TResult extends { error?: { statusCode?: number } | null }>(
  sendFn: () => Promise<TResult>,
): Promise<{ ok: true } | { ok: false; error: unknown }> {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const { error } = await sendFn();
      if (!error) return { ok: true };

      const code = typeof error.statusCode === "number" ? error.statusCode : 500;
      const isTransient = code >= 500 || code === 429;
      if (!isTransient || attempt === 1) {
        return { ok: false, error };
      }
    } catch (err) {
      if (attempt === 1) {
        return { ok: false, error: err };
      }
    }
    await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
  }

  return { ok: false, error: new Error("Email delivery failed after retry") };
}

/**
 * Validates private R2 backup snapshot filenames strictly against path traversal.
 */
export const SAFE_BACKUP_FILENAME_RE = /^backup-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}Z-(manual|scheduled)\.json$/;

export function isValidBackupFilename(filename: string): boolean {
  return SAFE_BACKUP_FILENAME_RE.test(filename);
}
