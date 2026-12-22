import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { newId, repo } from "@/lib/db";
import { audit } from "@/lib/data";

export async function POST(req: Request) {
  const session = await getSession();
  if (!session || !["OWNER", "MANAGER"].includes(session.role)) {
    return NextResponse.json({ error: "Only Owner or Manager can update OTA settings." }, { status: 403 });
  }
  const body = await req.json().catch(() => ({}));

  if (body.action === "map_room") {
    const channel = String(body.channel || "").trim();
    const otaRoomName = String(body.otaRoomName || "").trim();
    const roomTypeId = String(body.roomTypeId || "").trim();
    if (!channel || !otaRoomName || !roomTypeId) {
      return NextResponse.json({ error: "Channel, OTA room name, and room type are required." }, { status: 400 });
    }
    const rt = await repo.roomTypeById(session.hotelId, roomTypeId);
    if (!rt) return NextResponse.json({ error: "Room type not found." }, { status: 404 });

    await repo.upsertOtaMapping({
      id: newId(),
      hotelId: session.hotelId,
      channel,
      otaRoomName,
      roomTypeId,
    });
    await audit(session.hotelId, session, `OTA room mapped: ${channel} "${otaRoomName}" → ${rt.name}`);
    return NextResponse.json({ ok: true, message: "Room mapping saved." });
  }

  if (body.action === "save_ota_config") {
    const hotel = await repo.hotelById(session.hotelId);
    if (!hotel) return NextResponse.json({ error: "Hotel not found." }, { status: 404 });
    const token = hotel.otaInboundToken || newId().replace(/-/g, "").slice(0, 16);
    const commissions = {
      "Booking.com": Math.max(0, Math.min(50, Number(body.bookingComPct ?? 15))),
      Agoda: Math.max(0, Math.min(50, Number(body.agodaPct ?? 15))),
    };
    await repo.setHotelOtaConfig(session.hotelId, token, JSON.stringify(commissions));

    if (Array.isArray(body.allotments)) {
      for (const a of body.allotments) {
        const rt = await repo.roomTypeById(session.hotelId, String(a.roomTypeId));
        if (!rt) continue;
        const allot = a.otaAllotment === "" || a.otaAllotment === null ? null : Math.max(0, Number(a.otaAllotment));
        await repo.setRoomTypeOta(session.hotelId, rt.id, allot, rt.icalToken ?? null, rt.icalImportUrl ?? null);
      }
    }
    await audit(session.hotelId, session, "OTA commissions & room allotments updated");
    return NextResponse.json({ ok: true, message: "OTA settings saved." });
  }

  return NextResponse.json({ error: "Invalid action." }, { status: 400 });
}
