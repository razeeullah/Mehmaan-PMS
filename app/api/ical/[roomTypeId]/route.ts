import { NextResponse } from "next/server";
import { repo } from "@/lib/db";
import { buildIcalFeed } from "@/lib/ical";

export async function GET(req: Request, { params }: { params: Promise<{ roomTypeId: string }> }) {
  const { roomTypeId } = await params;
  const token = new URL(req.url).searchParams.get("token") || "";
  const hotels = await repo.hotels();

  let matchedHotel = null;
  let matchedRt = null;
  for (const h of hotels) {
    const rt = await repo.roomTypeById(h.id, roomTypeId);
    if (rt && rt.icalToken && rt.icalToken === token) {
      matchedHotel = h;
      matchedRt = rt;
      break;
    }
  }

  if (!matchedHotel || !matchedRt) {
    return NextResponse.json({ error: "Invalid or expired iCal feed token." }, { status: 403 });
  }

  const [rooms, reservations, icalBlocks] = await Promise.all([
    repo.rooms(matchedHotel.id),
    repo.reservations(matchedHotel.id),
    repo.icalBlocks(matchedHotel.id),
  ]);
  const rtRoomIds = new Set(rooms.filter((r) => r.roomTypeId === matchedRt!.id).map((r) => r.id));

  const events = [
    ...reservations
      .filter((r) => ["confirmed", "checked_in"].includes(r.status) && rtRoomIds.has(r.roomId))
      .map((r) => ({
        uid: r.id,
        checkIn: r.checkIn,
        checkOut: r.checkOut,
        summary: `Booked (${matchedRt!.name})`,
      })),
    ...icalBlocks
      .filter((b) => b.roomTypeId === matchedRt!.id)
      .map((b) => ({
        uid: b.uid,
        checkIn: b.checkIn,
        checkOut: b.checkOut,
        summary: b.summary,
      })),
  ];

  const ics = buildIcalFeed(matchedHotel.name, matchedRt.name, events);
  return new NextResponse(ics, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `inline; filename="${matchedRt.name.toLowerCase().replace(/\s+/g, "-")}.ics"`,
    },
  });
}
