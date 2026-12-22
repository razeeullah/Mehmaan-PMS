import { NextResponse } from "next/server";
import { ensureSeed } from "@/lib/seed";
import { createBooking } from "@/lib/data";
import { nightsBetween } from "@/lib/core";

// Public direct-booking endpoint (pilot hotel).
// Production: resolve hotel by slug, add rate limiting + captcha + advance payment.
export async function POST(req: Request) {
  const hotel = await ensureSeed();
  const body = await req.json().catch(() => ({}));
  try {
    const { reservation, room, roomType } = await createBooking(hotel.id, {
      guestName: body.guestName, phone: body.phone,
      checkIn: body.checkIn, checkOut: body.checkOut,
      roomTypeId: body.roomTypeId, guests: body.guests,
      source: "Direct website",
      notes: body.notes,
    }, "Direct booking page");
    const nights = nightsBetween(reservation.checkIn, reservation.checkOut);
    const res = NextResponse.json({
      ok: true,
      reservationId: reservation.id,
      roomNumber: room.number,
      roomTypeName: roomType.name,
      totalPaisa: roomType.baseRate * nights,
      nights,
      message: "Booking request received! Your room is held pending WhatsApp confirmation.",
    });
    res.cookies.set(
      "mehmaan_last_stay",
      JSON.stringify({
        id: reservation.id,
        name: body.guestName,
        phone: body.phone,
      }),
      {
        httpOnly: false,
        sameSite: "lax",
        path: "/",
        secure: process.env.NODE_ENV === "production",
        maxAge: 60 * 60 * 24 * 7,
      }
    );
    return res;
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Failed." }, { status: 400 });
  }
}
