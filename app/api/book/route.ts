import { NextResponse } from "next/server";
import { ensureSeed } from "@/lib/seed";
import { newId, nowISO, repo } from "@/lib/db";
import {
  computeDirectQuote,
  confirmDirectBooking,
  createDirectCheckoutHold,
} from "@/lib/direct-booking";

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const hotelSlug = body.hotelSlug ? String(body.hotelSlug) : "";
  const hotel = hotelSlug ? await repo.hotelBySlug(hotelSlug) : await ensureSeed();
  if (!hotel) {
    return NextResponse.json({ error: "Hotel not found." }, { status: 404 });
  }

  const action = String(body.action || "confirm");

  if (action === "quote") {
    const roomType = await repo.roomTypeById(hotel.id, String(body.roomTypeId || ""));
    if (!roomType) return NextResponse.json({ error: "Room type not found." }, { status: 404 });
    const code = body.promoCode ? String(body.promoCode).trim() : "";
    const promo = code ? await repo.promoByCode(hotel.id, code) : undefined;
    if (code && !promo) {
      return NextResponse.json({ error: "Promo code not found." }, { status: 400 });
    }
    const qRes = computeDirectQuote(
      hotel,
      roomType,
      String(body.checkIn || ""),
      String(body.checkOut || ""),
      promo,
      body.packageId ? String(body.packageId) : null
    );
    if (!qRes.ok) return NextResponse.json({ error: qRes.error }, { status: 400 });
    return NextResponse.json({ ok: true, quote: qRes.quote });
  }

  if (action === "hold") {
    const res = await createDirectCheckoutHold(hotel.id, {
      roomTypeId: String(body.roomTypeId || ""),
      checkIn: String(body.checkIn || ""),
      checkOut: String(body.checkOut || ""),
      guests: Number(body.guests || 2),
      promoCode: body.promoCode ? String(body.promoCode) : undefined,
      packageId: body.packageId ? String(body.packageId) : undefined,
    });
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
    return NextResponse.json({
      ok: true,
      holdId: res.hold.id,
      expiresAt: res.hold.expiresAt,
      roomNumber: res.roomNumber,
      roomTypeName: res.roomTypeName,
      quote: res.quote,
    });
  }

  if (action === "abandon") {
    const phone = String(body.phone || "").trim();
    const consent = Boolean(body.consent);
    if (!consent || !phone) {
      return NextResponse.json({ ok: true, skipped: true });
    }
    await repo.insertAbandonedBooking({
      id: newId(),
      hotelId: hotel.id,
      guestName: body.guestName ? String(body.guestName).trim() : null,
      phone,
      checkIn: String(body.checkIn || ""),
      checkOut: String(body.checkOut || ""),
      roomTypeId: body.roomTypeId ? String(body.roomTypeId) : null,
      consent: 1,
      status: "abandoned",
      createdAt: nowISO(),
    });
    return NextResponse.json({ ok: true });
  }

  // confirm (or legacy direct booking payload)
  const result = await confirmDirectBooking(hotel.id, {
    holdId: body.holdId ? String(body.holdId) : undefined,
    guestName: String(body.guestName || ""),
    phone: String(body.phone || ""),
    checkIn: String(body.checkIn || ""),
    checkOut: String(body.checkOut || ""),
    roomTypeId: String(body.roomTypeId || ""),
    guests: Number(body.guests || 2),
    notes: body.notes ? String(body.notes) : undefined,
    promoCode: body.promoCode ? String(body.promoCode) : undefined,
    packageId: body.packageId ? String(body.packageId) : undefined,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  const res = NextResponse.json({
    ok: true,
    reservationId: result.reservation.id,
    roomNumber: result.room.number,
    roomTypeName: result.roomType.name,
    totalPaisa: result.quote.totalPaisa,
    nights: result.quote.nights,
    depositPaisa: result.quote.depositPaisa,
    paymentConfigured: result.quote.paymentConfigured,
    message: "Direct booking confirmed!",
  });

  res.cookies.set(
    "mehmaan_last_stay",
    JSON.stringify({
      id: result.reservation.id,
      name: String(body.guestName || ""),
      phone: String(body.phone || ""),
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
}
