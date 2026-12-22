import crypto from "crypto";
import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { audit } from "@/lib/data";
import { newId, nowISO, repo } from "@/lib/db";
import { dispatchHotelWebhook, generateApiKey, INTEGRATION_DIRECTORY } from "@/lib/open-api";

export async function GET() {
  const session = await getSession();
  if (!session || !["OWNER", "MANAGER"].includes(session.role)) {
    return NextResponse.json({ error: "Owner or Manager role required." }, { status: 403 });
  }
  const [keys, webhooks, deliveries] = await Promise.all([
    repo.apiKeys(session.hotelId),
    repo.webhookSubscriptions(session.hotelId),
    repo.webhookDeliveries(session.hotelId),
  ]);

  return NextResponse.json({
    keys: keys.map((k) => ({
      id: k.id,
      name: k.name,
      keyPrefix: k.keyPrefix,
      scopes: JSON.parse(k.scopesJson || "[]"),
      ipAllowlist: k.ipAllowlistJson ? JSON.parse(k.ipAllowlistJson) : [],
      rateLimitPerMin: k.rateLimitPerMin,
      revoked: k.revoked === 1,
      lastUsedAt: k.lastUsedAt,
      createdAt: k.createdAt,
    })),
    webhooks: webhooks.map((w) => ({
      id: w.id,
      url: w.url,
      events: JSON.parse(w.eventsJson || "[]"),
      active: w.active === 1,
      createdAt: w.createdAt,
    })),
    deliveries,
    directory: INTEGRATION_DIRECTORY,
  });
}

export async function POST(req: Request) {
  const session = await getSession();
  if (!session || !["OWNER", "MANAGER"].includes(session.role)) {
    return NextResponse.json({ error: "Owner or Manager role required." }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const action = String(body.action || "");

  if (action === "create_key") {
    const name = String(body.name || "").trim();
    const scopes = Array.isArray(body.scopes) ? body.scopes.filter((s: unknown) => ["read", "reservations:write", "payments:write"].includes(String(s))) : ["read"];
    if (!name || scopes.length === 0) {
      return NextResponse.json({ error: "Key name and at least one scope required." }, { status: 400 });
    }
    const ipAllowlist = Array.isArray(body.ipAllowlist)
      ? body.ipAllowlist.map((ip: unknown) => String(ip).trim()).filter(Boolean)
      : [];
    const { rawKey, keyPrefix, keyHash } = generateApiKey();
    const row = {
      id: newId(),
      hotelId: session.hotelId,
      name,
      keyPrefix,
      keyHash,
      scopesJson: JSON.stringify(scopes),
      ipAllowlistJson: ipAllowlist.length ? JSON.stringify(ipAllowlist) : null,
      rateLimitPerMin: Math.max(5, Math.min(600, Number(body.rateLimitPerMin || 60))),
      revoked: 0,
      lastUsedAt: null,
      createdById: session.userId,
      createdAt: nowISO(),
    };
    await repo.insertApiKey(row);
    await audit(session.hotelId, session, `API key created: ${name} (${keyPrefix}…, scopes: ${scopes.join(",")})`);
    // Return rawKey ONCE — never stored or returned again
    return NextResponse.json({ ok: true, rawKey, keyPrefix, id: row.id });
  }

  if (action === "revoke_key") {
    const id = String(body.id || "");
    await repo.revokeApiKey(session.hotelId, id);
    await audit(session.hotelId, session, `API key revoked (${id.slice(0, 8)})`);
    return NextResponse.json({ ok: true });
  }

  if (action === "create_webhook") {
    const url = String(body.url || "").trim();
    const events = Array.isArray(body.events) && body.events.length > 0 ? body.events : ["*"];
    if (!url.startsWith("http")) {
      return NextResponse.json({ error: "Valid http(s) webhook URL required." }, { status: 400 });
    }
    const secret = `whsec_${crypto.randomBytes(20).toString("hex")}`;
    const row = {
      id: newId(),
      hotelId: session.hotelId,
      url,
      secret,
      eventsJson: JSON.stringify(events),
      active: 1,
      createdAt: nowISO(),
    };
    await repo.insertWebhookSubscription(row);
    await audit(session.hotelId, session, `Webhook subscription added: ${url}`);
    return NextResponse.json({ ok: true, id: row.id, secret });
  }

  if (action === "delete_webhook") {
    await repo.deleteWebhookSubscription(session.hotelId, String(body.id || ""));
    await audit(session.hotelId, session, `Webhook subscription deactivated`);
    return NextResponse.json({ ok: true });
  }

  if (action === "test_webhook") {
    await dispatchHotelWebhook(session.hotelId, "webhook.test", {
      message: "Synthetic test event from Mehmaan PMS",
      triggeredBy: session.name,
    });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}
