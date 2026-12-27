import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";

export type RateLimitBucket =
  | "xray"
  | "firewall"
  | "recover"
  | "family_log"
  | "family_digest"
  | "tts"
  | "translate"
  | "sms_ingest"
  | "sms_poll";

interface BucketConfig {
  perMinute: number;
  perHour: number;
  globalPerHour: number;
}

const BUCKET_LIMITS: Record<RateLimitBucket, BucketConfig> = {
  xray: { perMinute: 8, perHour: 35, globalPerHour: 200 },
  firewall: { perMinute: 12, perHour: 60, globalPerHour: 300 },
  recover: { perMinute: 12, perHour: 50, globalPerHour: 250 },
  family_log: { perMinute: 12, perHour: 60, globalPerHour: 250 },
  family_digest: { perMinute: 8, perHour: 30, globalPerHour: 150 },
  tts: { perMinute: 25, perHour: 120, globalPerHour: 400 },
  translate: { perMinute: 25, perHour: 120, globalPerHour: 400 },
  sms_ingest: { perMinute: 15, perHour: 80, globalPerHour: 300 },
  sms_poll: { perMinute: 60, perHour: 1200, globalPerHour: 6000 },
};

const MAX_TRACKED_KEYS = 5000;
const MINUTE_MS = 60_000;
const HOUR_MS = 3_600_000;

interface RateLimitStore {
  perIp: Map<string, number[]>;
  global: Map<string, number[]>;
}

const globalForSecurity = globalThis as typeof globalThis & {
  __rupiyaRateLimitStore?: RateLimitStore;
};

function getRateLimitStore(): RateLimitStore {
  if (!globalForSecurity.__rupiyaRateLimitStore) {
    globalForSecurity.__rupiyaRateLimitStore = {
      perIp: new Map(),
      global: new Map(),
    };
  }
  return globalForSecurity.__rupiyaRateLimitStore;
}

export function getClientIp(request: NextRequest): string {
  const realIp = request.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp.slice(0, 64);

  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first.slice(0, 64);
  }

  return "unknown";
}

function pruneAndRecord(
  map: Map<string, number[]>,
  key: string,
  now: number,
  maxPerMinute: number,
  maxPerHour: number
): { allowed: boolean; retryAfterSec: number; remainingMinute: number } {
  const existing = map.get(key) ?? [];
  const hourCutoff = now - HOUR_MS;
  const minuteCutoff = now - MINUTE_MS;

  const recentHour = existing.filter((ts) => ts > hourCutoff);
  const recentMinute = recentHour.filter((ts) => ts > minuteCutoff);

  if (recentMinute.length >= maxPerMinute) {
    const oldestMinute = recentMinute[0] ?? now;
    const retryAfterSec = Math.max(
      1,
      Math.ceil((oldestMinute + MINUTE_MS - now) / 1000)
    );
    map.set(key, recentHour);
    return { allowed: false, retryAfterSec, remainingMinute: 0 };
  }

  if (recentHour.length >= maxPerHour) {
    const oldestHour = recentHour[0] ?? now;
    const retryAfterSec = Math.max(
      5,
      Math.ceil((oldestHour + HOUR_MS - now) / 1000)
    );
    map.set(key, recentHour);
    return { allowed: false, retryAfterSec, remainingMinute: 0 };
  }

  recentHour.push(now);
  // Bounded map eviction to prevent memory exhaustion from spoofed IPs
  if (map.size >= MAX_TRACKED_KEYS && !map.has(key)) {
    const firstKey = map.keys().next().value;
    if (firstKey !== undefined) {
      map.delete(firstKey);
    }
  }
  map.set(key, recentHour);

  return {
    allowed: true,
    retryAfterSec: 0,
    remainingMinute: Math.max(0, maxPerMinute - (recentMinute.length + 1)),
  };
}

function timingSafeMatch(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function extractHostname(urlStr: string): string | null {
  try {
    return new URL(urlStr).hostname.toLowerCase();
  } catch {
    return null;
  }
}

function isSameOriginBrowserRequest(request: NextRequest): boolean {
  const hostHeader = (
    request.headers.get("x-forwarded-host") ||
    request.headers.get("host") ||
    ""
  )
    .split(",")[0]
    .trim()
    .toLowerCase()
    .replace(/:\d+$/, "");

  const allowedHosts = new Set<string>();
  if (hostHeader) allowedHosts.add(hostHeader);

  for (const envHost of [
    process.env.VERCEL_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL,
    process.env.VERCEL_BRANCH_URL,
  ]) {
    if (envHost) {
      allowedHosts.add(envHost.replace(/^https?:\/\//i, "").toLowerCase());
    }
  }

  if (process.env.NODE_ENV !== "production") {
    allowedHosts.add("localhost");
    allowedHosts.add("127.0.0.1");
  }

  const origin = request.headers.get("origin");
  if (origin) {
    const originHost = extractHostname(origin);
    return Boolean(originHost && allowedHosts.has(originHost));
  }

  const referer = request.headers.get("referer");
  if (referer) {
    const refererHost = extractHostname(referer);
    return Boolean(refererHost && allowedHosts.has(refererHost));
  }

  const fetchSite = request.headers.get("sec-fetch-site")?.toLowerCase();
  if (fetchSite === "same-origin" || fetchSite === "same-site") {
    return true;
  }

  return false;
}

export interface GuardOptions {
  bucket: RateLimitBucket;
  maxBodyBytes?: number;
  /**
   * When true, permits non-browser webhook callers (e.g. Android MacroDroid / Tasker).
   * If RUPIYA_SMS_WEBHOOK_SECRET is set in env, non-same-origin callers must pass it.
   */
  allowExternalWebhook?: boolean;
}

export interface GuardResult {
  response: NextResponse | null;
  headers: Record<string, string>;
}

/**
 * Unified security guard for all Rupiya API routes:
 * 1. Cross-site / Origin enforcement (stops external sites & unauthorized scrapers from burning Sarvam credits)
 * 2. Content-Length pre-check (rejects oversized payloads before buffering)
 * 3. Per-IP sliding-window + global per-instance rate limiting
 */
export function guardApiRequest(
  request: NextRequest,
  options: GuardOptions
): GuardResult {
  const baseHeaders: Record<string, string> = {
    "Cache-Control": "no-store, private",
    "X-Content-Type-Options": "nosniff",
  };

  // 1. Always block explicit cross-site browser requests
  const fetchSite = request.headers.get("sec-fetch-site")?.toLowerCase();
  if (fetchSite === "cross-site") {
    return {
      headers: baseHeaders,
      response: NextResponse.json(
        { error: "Cross-site requests are not permitted." },
        { status: 403, headers: baseHeaders }
      ),
    };
  }

  const sameOrigin = isSameOriginBrowserRequest(request);
  const isProd = process.env.NODE_ENV === "production";

  if (!sameOrigin) {
    if (options.allowExternalWebhook) {
      const webhookSecret = process.env.RUPIYA_SMS_WEBHOOK_SECRET?.trim();
      if (webhookSecret) {
        const providedHeader =
          request.headers.get("x-rupiya-webhook-secret")?.trim() ||
          request.headers
            .get("authorization")
            ?.replace(/^Bearer\s+/i, "")
            .trim() ||
          "";
        if (!providedHeader || !timingSafeMatch(providedHeader, webhookSecret)) {
          return {
            headers: baseHeaders,
            response: NextResponse.json(
              { error: "Unauthorized webhook request." },
              { status: 401, headers: baseHeaders }
            ),
          };
        }
      }
    } else if (isProd) {
      // Block direct cross-origin or unauthenticated non-browser calls to paid AI endpoints in production
      return {
        headers: baseHeaders,
        response: NextResponse.json(
          { error: "Requests must originate from the Rupiya web app." },
          { status: 403, headers: baseHeaders }
        ),
      };
    }
  }

  // 2. Content-Length guard before reading body
  if (options.maxBodyBytes && options.maxBodyBytes > 0) {
    const contentLengthHeader = request.headers.get("content-length");
    if (contentLengthHeader) {
      const declaredBytes = Number(contentLengthHeader);
      if (Number.isFinite(declaredBytes) && declaredBytes > options.maxBodyBytes) {
        return {
          headers: baseHeaders,
          response: NextResponse.json(
            {
              error: `Request payload exceeds the ${Math.round(
                options.maxBodyBytes / (1024 * 1024) >= 1
                  ? options.maxBodyBytes / (1024 * 1024)
                  : Math.ceil(options.maxBodyBytes / 1024)
              )}${options.maxBodyBytes >= 1024 * 1024 ? "MB" : "KB"} limit.`,
            },
            { status: 413, headers: baseHeaders }
          ),
        };
      }
    }
  }

  // 3. Per-IP and global sliding-window rate limiting
  const cfg = BUCKET_LIMITS[options.bucket];
  const store = getRateLimitStore();
  const now = Date.now();
  const clientIp = getClientIp(request);
  const ipKey = `${options.bucket}:${clientIp}`;

  const ipCheck = pruneAndRecord(
    store.perIp,
    ipKey,
    now,
    cfg.perMinute,
    cfg.perHour
  );
  if (!ipCheck.allowed) {
    const headers = {
      ...baseHeaders,
      "Retry-After": String(ipCheck.retryAfterSec),
      "X-RateLimit-Limit": String(cfg.perMinute),
      "X-RateLimit-Remaining": "0",
    };
    return {
      headers,
      response: NextResponse.json(
        {
          error: `Too many requests. Please wait ${ipCheck.retryAfterSec}s and try again.`,
        },
        { status: 429, headers }
      ),
    };
  }

  const globalCheck = pruneAndRecord(
    store.global,
    options.bucket,
    now,
    cfg.globalPerHour,
    cfg.globalPerHour
  );
  if (!globalCheck.allowed) {
    const headers = {
      ...baseHeaders,
      "Retry-After": String(globalCheck.retryAfterSec),
    };
    return {
      headers,
      response: NextResponse.json(
        { error: "Service is experiencing high demand. Please retry shortly." },
        { status: 429, headers }
      ),
    };
  }

  return {
    response: null,
    headers: {
      ...baseHeaders,
      "X-RateLimit-Limit": String(cfg.perMinute),
      "X-RateLimit-Remaining": String(ipCheck.remainingMinute),
    },
  };
}

export const MAX_DOCUMENT_UPLOAD_BYTES = 8 * 1024 * 1024; // 8 MB
export const MAX_AUDIO_UPLOAD_BYTES = 6 * 1024 * 1024; // 6 MB

const ALLOWED_DOCUMENT_MIMES = new Set([
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "text/plain",
  "text/csv",
  "text/markdown",
  "application/octet-stream",
]);

const ALLOWED_DOCUMENT_EXT = /\.(pdf|png|jpe?g|webp|txt|csv|md)$/i;

export function validateDocumentUpload(file: File): string | null {
  if (file.size <= 0) return "Uploaded file is empty.";
  if (file.size > MAX_DOCUMENT_UPLOAD_BYTES) {
    return "Uploaded document exceeds the 8 MB limit.";
  }
  const mime = (file.type || "").toLowerCase().split(";")[0].trim();
  const hasAllowedExt = ALLOWED_DOCUMENT_EXT.test(file.name || "");
  if (mime && !ALLOWED_DOCUMENT_MIMES.has(mime)) {
    return "Unsupported file type. Upload a PDF, PNG, JPG, WEBP, TXT, or CSV file.";
  }
  if ((!mime || mime === "application/octet-stream") && !hasAllowedExt) {
    return "Unsupported file extension. Upload a PDF, PNG, JPG, WEBP, TXT, or CSV file.";
  }
  return null;
}

const ALLOWED_AUDIO_MIMES = new Set([
  "audio/webm",
  "audio/mp4",
  "audio/mpeg",
  "audio/mp3",
  "audio/wav",
  "audio/x-wav",
  "audio/ogg",
  "audio/m4a",
  "audio/x-m4a",
  "audio/aac",
  "application/octet-stream",
]);

const ALLOWED_AUDIO_EXT = /\.(webm|m4a|mp4|mp3|wav|ogg|aac)$/i;

export function validateAudioUpload(file: File): string | null {
  if (file.size <= 0) return "Audio recording is empty.";
  if (file.size > MAX_AUDIO_UPLOAD_BYTES) {
    return "Audio recording exceeds the 6 MB limit.";
  }
  const mime = (file.type || "").toLowerCase().split(";")[0].trim();
  const hasAllowedExt = ALLOWED_AUDIO_EXT.test(file.name || "");
  if (mime && !ALLOWED_AUDIO_MIMES.has(mime)) {
    return "Unsupported audio format.";
  }
  if ((!mime || mime === "application/octet-stream") && !hasAllowedExt) {
    return "Unsupported audio file extension.";
  }
  return null;
}

/**
 * Logs full internal diagnostics server-side while returning a safe, sanitized error to clients.
 */
export function safeErrorResponse(
  routeTag: string,
  err: unknown,
  fallbackMessage: string,
  headers?: Record<string, string>
): NextResponse {
  console.error(`[rupiya:${routeTag}]`, err);
  return NextResponse.json(
    { error: fallbackMessage },
    {
      status: 500,
      headers: {
        "Cache-Control": "no-store, private",
        ...headers,
      },
    }
  );
}
