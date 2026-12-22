import crypto from "crypto";
import { NextResponse } from "next/server";
import { newId, nowISO, repo, type ApiKey } from "./db";

export type ApiScope = "read" | "reservations:write" | "payments:write";

export function hashApiKey(rawKey: string): string {
  return crypto.createHash("sha256").update(rawKey).digest("hex");
}

export function generateApiKey() {
  const random = crypto.randomBytes(24).toString("hex");
  const rawKey = `mpms_live_${random}`;
  const keyPrefix = rawKey.slice(0, 16);
  const keyHash = hashApiKey(rawKey);
  return { rawKey, keyPrefix, keyHash };
}

export function apiError(status: number, code: string, message: string) {
  return NextResponse.json({ error: { code, message } }, { status });
}

export function paginate<T>(items: T[], searchParams: URLSearchParams) {
  const page = Math.max(1, Number(searchParams.get("page") || 1));
  const limit = Math.max(1, Math.min(100, Number(searchParams.get("limit") || 20)));
  const start = (page - 1) * limit;
  return {
    data: items.slice(start, start + limit),
    pagination: {
      page,
      limit,
      total: items.length,
      totalPages: Math.max(1, Math.ceil(items.length / limit)),
    },
  };
}

const keyRateWindow = new Map<string, number[]>();

export async function authenticateApiKey(
  req: Request,
  requiredScope: ApiScope
): Promise<{ ok: true; key: ApiKey } | { ok: false; response: NextResponse }> {
  const authHeader = req.headers.get("authorization") || "";
  const xKey = req.headers.get("x-api-key") || "";
  const rawKey = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : xKey.trim();

  if (!rawKey) {
    return { ok: false, response: apiError(401, "missing_api_key", "Provide Authorization: Bearer <key> or x-api-key header.") };
  }

  const key = await repo.apiKeyByHash(hashApiKey(rawKey));
  if (!key || key.revoked === 1) {
    return { ok: false, response: apiError(401, "invalid_api_key", "API key is invalid or revoked.") };
  }

  // IP allowlist check
  if (key.ipAllowlistJson) {
    try {
      const allowlist = JSON.parse(key.ipAllowlistJson) as string[];
      if (Array.isArray(allowlist) && allowlist.length > 0) {
        const reqIp = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim();
        if (!reqIp || !allowlist.includes(reqIp)) {
          await repo.insertAudit(key.hotelId, key.id, `API:${key.keyPrefix}`, `${new URL(req.url).pathname} → 403 IP blocked`);
          return { ok: false, response: apiError(403, "ip_not_allowed", "Request IP is not in key allowlist.") };
        }
      }
    } catch {}
  }

  // Scope check
  let scopes: string[] = [];
  try {
    scopes = JSON.parse(key.scopesJson) as string[];
  } catch {}
  if (!scopes.includes(requiredScope)) {
    await repo.insertAudit(key.hotelId, key.id, `API:${key.keyPrefix}`, `${new URL(req.url).pathname} → 403 missing scope ${requiredScope}`);
    return { ok: false, response: apiError(403, "insufficient_scope", `API key lacks required scope: ${requiredScope}`) };
  }

  // Per-key rate limit
  const now = Date.now();
  const cutoff = now - 60_000;
  const times = (keyRateWindow.get(key.id) || []).filter((t) => t > cutoff);
  if (times.length >= (key.rateLimitPerMin || 60)) {
    return { ok: false, response: apiError(429, "rate_limited", "API key rate limit exceeded. Try again in 1 minute.") };
  }
  times.push(now);
  keyRateWindow.set(key.id, times);

  await repo.touchApiKey(key.id);
  await repo.insertAudit(key.hotelId, key.id, `API:${key.keyPrefix}`, `${req.method} ${new URL(req.url).pathname} → 200`);
  return { ok: true, key };
}

export function signWebhookPayload(payloadJson: string, secret: string): string {
  return "sha256=" + crypto.createHmac("sha256", secret).update(payloadJson).digest("hex");
}

export async function dispatchHotelWebhook(
  hotelId: string,
  event: string,
  data: Record<string, unknown>,
  maxAttempts = 3
) {
  const subs = (await repo.webhookSubscriptions(hotelId)).filter((s) => s.active === 1);
  for (const sub of subs) {
    let events: string[] = [];
    try {
      events = JSON.parse(sub.eventsJson) as string[];
    } catch {}
    if (!events.includes("*") && !events.includes(event)) continue;

    const payloadJson = JSON.stringify({
      id: newId(),
      event,
      hotelId,
      timestamp: nowISO(),
      data,
    });
    const sig = signWebhookPayload(payloadJson, sub.secret);

    let status: "delivered" | "failed" = "failed";
    let attempts = 0;
    let responseStatus: number | null = null;
    let errorMessage: string | null = null;

    for (let i = 0; i < maxAttempts; i++) {
      attempts += 1;
      try {
        const res = await fetch(sub.url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Mehmaan-Event": event,
            "X-Mehmaan-Signature": sig,
          },
          body: payloadJson,
        });
        responseStatus = res.status;
        if (res.ok) {
          status = "delivered";
          errorMessage = null;
          break;
        }
        errorMessage = `HTTP ${res.status}`;
      } catch (e) {
        errorMessage = e instanceof Error ? e.message : "Network error";
      }
      if (i < maxAttempts - 1) {
        await new Promise((r) => setTimeout(r, 80 * (i + 1)));
      }
    }

    await repo.insertWebhookDelivery({
      id: newId(),
      hotelId,
      subscriptionId: sub.id,
      event,
      payloadJson,
      status,
      attempts,
      responseStatus,
      errorMessage,
      createdAt: nowISO(),
    });
  }
}

export const INTEGRATION_DIRECTORY = [
  {
    name: "Mehmaan Open REST API (v1) & Webhooks",
    category: "Developer / Anti-Lock-In",
    status: "Live",
    detail: "Versioned REST endpoints, scoped API keys, OpenAPI 3.1 spec, and HMAC-signed webhooks.",
  },
  {
    name: "Excel / CSV Import & Full Data Exit ZIP",
    category: "Onboarding & Data Portability",
    status: "Live",
    detail: "Dry-run Excel onboarding with undo + one-click full hotel data ZIP export anytime.",
  },
  {
    name: "Booking.com & Agoda Bridge (Email Drafts + iCal)",
    category: "Channels / OTAs",
    status: "Live",
    detail: "Inbound email-to-draft parsing, periodic iCal sync, and overbooking allotment alerts.",
  },
  {
    name: "WhatsApp Guest Messaging & Unified Inbox",
    category: "Guest Messaging",
    status: "Live",
    detail: "Human-approved wa.me deep links out of the box; Meta Cloud API ready when credentials are added.",
  },
  {
    name: "PRA e-IMS & FBR/PRAL E-Invoicing Adapters",
    category: "Tax & Compliance",
    status: "In progress",
    detail: "Sandbox-verified adapter layer and tax-ready invoices; production requires per-hotel authority certification.",
  },
  {
    name: "JazzCash / Easypaisa Direct Payment Webhooks",
    category: "Payments",
    status: "Planned",
    detail: "Currently supports hotel's own account details & gateway links; automated merchant webhook confirmation is planned.",
  },
];

export const OPENAPI_SPEC = {
  openapi: "3.1.0",
  info: {
    title: "Mehmaan PMS Public REST API",
    version: "1.0.0",
    description:
      "Tenant-isolated, scoped REST API for Pakistani hotels. Use per-hotel API keys (Bearer token) created in API & Integrations.",
  },
  servers: [{ url: "/api/v1" }],
  components: {
    securitySchemes: {
      bearerAuth: { type: "http", scheme: "bearer" },
    },
  },
  security: [{ bearerAuth: [] }],
  paths: {
    "/rooms": {
      get: { summary: "List rooms & housekeeping status (scope: read)", responses: { "200": { description: "Paginated rooms" } } },
    },
    "/rates": {
      get: { summary: "List room types & base rates in paisa (scope: read)", responses: { "200": { description: "Room types" } } },
    },
    "/availability": {
      get: {
        summary: "Live availability by date range (scope: read)",
        parameters: [
          { name: "checkIn", in: "query", required: true, schema: { type: "string", example: "2026-12-28" } },
          { name: "checkOut", in: "query", required: true, schema: { type: "string", example: "2026-12-30" } },
        ],
        responses: { "200": { description: "Available count per room type" } },
      },
    },
    "/reservations": {
      get: { summary: "List reservations with pagination & date filters (scope: read)", responses: { "200": { description: "Paginated reservations" } } },
      post: { summary: "Create reservation using live PMS availability (scope: reservations:write)", responses: { "201": { description: "Created reservation" } } },
    },
    "/reservations/{id}": {
      patch: { summary: "Update reservation status (checkin/checkout/cancel) or notes (scope: reservations:write)", responses: { "200": { description: "Updated" } } },
    },
    "/guests": {
      get: { summary: "List guests with masked ID numbers (scope: read)", responses: { "200": { description: "Paginated guests" } } },
    },
    "/folios": {
      get: { summary: "List folio charges & payments for a reservation (scope: read)", responses: { "200": { description: "Folio ledger" } } },
      post: { summary: "Post charge or payment to a folio (scope: payments:write)", responses: { "201": { description: "Posted" } } },
    },
  },
};
