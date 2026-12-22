import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { newId, nowISO, repo } from "@/lib/db";
import { audit } from "@/lib/data";
import { parseOtaEmail } from "@/lib/ota-parser";

export async function POST(req: Request) {
  const { searchParams } = new URL(req.url);
  const token = searchParams.get("token");

  let hotelId = "";
  let actorName = "OTA Inbound Email";
  if (token) {
    const hotel = await repo.hotelByOtaToken(token);
    if (!hotel) return NextResponse.json({ error: "Invalid inbound token." }, { status: 403 });
    hotelId = hotel.id;
  } else {
    const session = await getSession();
    if (!session || session.role === "HOUSEKEEPING") {
      return NextResponse.json({ error: "Not authorized." }, { status: 403 });
    }
    hotelId = session.hotelId;
    actorName = session.name;
  }

  const body = await req.json().catch(() => ({}));
  const rawText = String(body.rawText || body.text || body.body || "").trim();
  const subject = String(body.subject || "");
  if (!rawText) return NextResponse.json({ error: "Email content is required." }, { status: 400 });

  const parsed = parseOtaEmail(rawText, subject);
  const [hotel, existingDrafts, mappings, reservations] = await Promise.all([
    repo.hotelById(hotelId),
    repo.otaDrafts(hotelId),
    repo.otaMappings(hotelId),
    repo.reservations(hotelId),
  ]);

  // Deduplicate by OTA booking ID + action
  if (parsed.otaBookingId) {
    const dup = existingDrafts.find(
      (d) =>
        d.otaBookingId === parsed.otaBookingId &&
        d.action === parsed.action &&
        ["pending", "confirmed"].includes(d.status)
    );
    if (dup) {
      return NextResponse.json({
        ok: true,
        deduplicated: true,
        draftId: dup.id,
        message: `Duplicate email ignored — draft for ${parsed.otaBookingId} already exists.`,
      });
    }
  }

  const mapped = parsed.otaRoomName
    ? mappings.find(
        (m) =>
          m.channel.toLowerCase() === parsed.source.toLowerCase() &&
          m.otaRoomName.toLowerCase() === parsed.otaRoomName.toLowerCase()
      )
    : undefined;

  let commissionPaisa = parsed.commissionPaisa;
  if (!commissionPaisa && parsed.totalPaisa > 0 && hotel?.otaCommissionsJson) {
    try {
      const comms = JSON.parse(hotel.otaCommissionsJson) as Record<string, number>;
      const pct = comms[parsed.source] ?? comms["OTA"] ?? 15;
      commissionPaisa = Math.round((parsed.totalPaisa * pct) / 100);
    } catch {}
  }

  const linkedRes = parsed.otaBookingId
    ? reservations.find((r) => r.otaBookingId === parsed.otaBookingId)
    : undefined;

  const draftId = newId();
  await repo.insertOtaDraft({
    id: draftId,
    hotelId,
    source: parsed.source,
    otaBookingId: parsed.otaBookingId,
    action: parsed.action,
    status: "pending",
    guestName: parsed.guestName,
    phone: parsed.phone,
    checkIn: parsed.checkIn,
    checkOut: parsed.checkOut,
    otaRoomName: parsed.otaRoomName,
    roomTypeId: mapped?.roomTypeId || null,
    guests: parsed.guests,
    totalPaisa: parsed.totalPaisa,
    commissionPaisa,
    rawText,
    parseError: parsed.parseError,
    linkedReservationId: linkedRes?.id || null,
    createdAt: nowISO(),
  });

  await audit(
    hotelId,
    { name: actorName },
    `OTA ${parsed.action} draft received (${parsed.source}${parsed.otaBookingId ? ` #${parsed.otaBookingId}` : ""})`
  );

  return NextResponse.json({
    ok: true,
    draftId,
    action: parsed.action,
    parseError: parsed.parseError,
    message: parsed.parseError
      ? "Email saved as manual-entry draft."
      : `Parsed ${parsed.source} ${parsed.action} into OTA Inbox.`,
  });
}
