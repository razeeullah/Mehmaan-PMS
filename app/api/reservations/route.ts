import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { createBooking } from "@/lib/data";

export async function POST(req: Request) {
  const session = await getSession();
  if (!session || session.role === "HOUSEKEEPING") {
    return NextResponse.json({ error: "Not authorized." }, { status: 403 });
  }
  const body = await req.json().catch(() => ({}));
  try {
    const customRate = Number(body.customRate);
    const { room } = await createBooking(session.hotelId, {
      guestName: body.guestName, phone: body.phone,
      checkIn: body.checkIn, checkOut: body.checkOut,
      roomTypeId: body.roomTypeId, guests: body.guests,
      source: body.source || "Walk-in",
      roomId: body.roomId || undefined,
      ratePerNight: customRate > 0 ? Math.round(customRate * 100) : undefined,
      notes: body.notes || undefined,
    }, session.name);
    return NextResponse.json({ ok: true, message: `Booking created — Room ${room.number} assigned.` });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Failed." }, { status: 400 });
  }
}
