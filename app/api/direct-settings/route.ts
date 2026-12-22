import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { audit } from "@/lib/data";
import { newId, nowISO, repo } from "@/lib/db";
import { parseDirectBookConfig } from "@/lib/direct-booking";

export async function GET() {
  const session = await getSession();
  if (!session || !["OWNER", "MANAGER"].includes(session.role)) {
    return NextResponse.json({ error: "Owner or Manager role required." }, { status: 403 });
  }
  const [hotel, promos, abandoned, roomTypes] = await Promise.all([
    repo.hotelById(session.hotelId),
    repo.promoCodes(session.hotelId),
    repo.abandonedBookings(session.hotelId),
    repo.roomTypes(session.hotelId),
  ]);
  if (!hotel) return NextResponse.json({ error: "Hotel not found." }, { status: 404 });

  return NextResponse.json({
    hotelSlug: hotel.slug,
    config: parseDirectBookConfig(hotel.directBookConfigJson),
    promos,
    abandoned,
    roomTypes: roomTypes.map((rt) => ({ id: rt.id, name: rt.name })),
  });
}

export async function POST(req: Request) {
  const session = await getSession();
  if (!session || !["OWNER", "MANAGER"].includes(session.role)) {
    return NextResponse.json({ error: "Owner or Manager role required." }, { status: 403 });
  }
  const body = await req.json().catch(() => ({}));
  const action = String(body.action || "save_config");

  if (action === "save_config") {
    const cfg = {
      photos: Array.isArray(body.photos) ? body.photos.map(String).filter(Boolean) : [],
      mapUrl: String(body.mapUrl || "").trim(),
      cancellationPolicy: String(body.cancellationPolicy || "").trim(),
      depositRule: ["none", "first_night", "percent"].includes(body.depositRule) ? body.depositRule : "none",
      depositPercent: Math.max(0, Math.min(100, Number(body.depositPercent ?? 50))),
      paymentGatewayUrl: String(body.paymentGatewayUrl || "").trim(),
      taxPct: Math.max(0, Math.min(100, Number(body.taxPct ?? 0))),
      serviceChargePct: Math.max(0, Math.min(100, Number(body.serviceChargePct ?? 0))),
      packages: Array.isArray(body.packages) ? body.packages : [],
      roomAmenities: body.roomAmenities && typeof body.roomAmenities === "object" ? body.roomAmenities : {},
    };
    await repo.setDirectBookConfig(session.hotelId, JSON.stringify(cfg));
    await audit(session.hotelId, session, `Direct booking settings updated (deposit: ${cfg.depositRule}, tax: ${cfg.taxPct}%)`);
    return NextResponse.json({ ok: true, config: cfg });
  }

  if (action === "create_promo") {
    const code = String(body.code || "").trim().toUpperCase();
    const discountType = body.discountType === "flat" ? "flat" : "percent";
    const value = Math.max(1, Number(body.value || 0));
    if (!code || !value) {
      return NextResponse.json({ error: "Promo code and positive value are required." }, { status: 400 });
    }
    const row = {
      id: newId(),
      hotelId: session.hotelId,
      code,
      discountType,
      value,
      validFrom: body.validFrom ? String(body.validFrom) : null,
      validTo: body.validTo ? String(body.validTo) : null,
      roomTypeId: body.roomTypeId ? String(body.roomTypeId) : null,
      maxUses: Math.max(1, Number(body.maxUses || 100)),
      usedCount: 0,
      active: 1,
      createdAt: nowISO(),
    };
    await repo.insertPromo(row);
    await audit(session.hotelId, session, `Promo code created: ${code} (${discountType} ${value})`);
    return NextResponse.json({ ok: true, promo: row });
  }

  if (action === "update_abandoned") {
    const id = String(body.id || "");
    const status = ["recovered", "dismissed"].includes(body.status) ? String(body.status) : "dismissed";
    await repo.updateAbandonedStatus(session.hotelId, id, status);
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}
