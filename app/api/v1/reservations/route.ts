import { NextResponse } from "next/server";
import { repo } from "@/lib/db";
import { createBooking } from "@/lib/data";
import { apiError, authenticateApiKey, dispatchHotelWebhook, paginate } from "@/lib/open-api";

export async function GET(req: Request) {
  const auth = await authenticateApiKey(req, "read");
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(req.url);
  const from = searchParams.get("from");
  const to = searchParams.get("to");

  const [reservations, rooms, guests] = await Promise.all([
    repo.reservations(auth.key.hotelId),
    repo.rooms(auth.key.hotelId),
    repo.guests(auth.key.hotelId),
  ]);
  const rmMap = new Map(rooms.map((r) => [r.id, r.number]));
  const gMap = new Map(guests.map((g) => [g.id, g.name]));

  const filtered = reservations
    .filter((r) => (!from || r.checkOut >= from) && (!to || r.checkIn <= to))
    .map((r) => ({
      id: r.id,
      roomId: r.roomId,
      roomNumber: rmMap.get(r.roomId) || "",
      guestId: r.guestId,
      guestName: gMap.get(r.guestId) || "",
      checkIn: r.checkIn,
      checkOut: r.checkOut,
      guests: r.guests,
      status: r.status,
      source: r.source,
      ratePerNightPaisa: r.ratePerNight,
      createdAt: r.createdAt,
    }));

  return NextResponse.json(paginate(filtered, searchParams));
}

export async function POST(req: Request) {
  const auth = await authenticateApiKey(req, "reservations:write");
  if (!auth.ok) return auth.response;

  const body = await req.json().catch(() => ({}));
  try {
    const result = await createBooking(
      auth.key.hotelId,
      {
        guestName: String(body.guestName || ""),
        phone: String(body.phone || ""),
        checkIn: String(body.checkIn || ""),
        checkOut: String(body.checkOut || ""),
        roomTypeId: String(body.roomTypeId || ""),
        roomId: body.roomId ? String(body.roomId) : undefined,
        guests: Number(body.guests || 2),
        source: String(body.source || "Open API"),
        ratePerNight: body.ratePerNightRs ? Number(body.ratePerNightRs) : undefined,
        notes: body.notes ? String(body.notes) : undefined,
      },
      `API:${auth.key.keyPrefix}`
    );

    await dispatchHotelWebhook(auth.key.hotelId, "reservation.created", {
      reservationId: result.reservation.id,
      roomId: result.room.id,
      checkIn: result.reservation.checkIn,
      checkOut: result.reservation.checkOut,
      status: result.reservation.status,
    });

    return NextResponse.json({ data: result.reservation }, { status: 201 });
  } catch (e) {
    return apiError(409, "booking_failed", e instanceof Error ? e.message : "Could not create reservation.");
  }
}
