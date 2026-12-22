import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { createBooking } from "@/lib/data";
import { repo } from "@/lib/db";
import { sendCheckInWelcome, sendSelfCheckInInvite, stayPortalPath } from "@/lib/whatsapp";

export async function POST(req: Request) {
  const session = await getSession();
  if (!session || session.role === "HOUSEKEEPING") {
    return NextResponse.json({ error: "Not authorized." }, { status: 403 });
  }
  const body = await req.json().catch(() => ({}));
  try {
    const customRate = Number(body.customRate);
    const autoCheckIn = Boolean(body.autoCheckIn);
    const { reservation, room, guest } = await createBooking(session.hotelId, {
      guestName: body.guestName,
      phone: body.phone,
      checkIn: body.checkIn,
      checkOut: body.checkOut,
      roomTypeId: body.roomTypeId,
      guests: body.guests,
      source: body.source || "Walk-in",
      roomId: body.roomId || undefined,
      ratePerNight: customRate > 0 ? Math.round(customRate * 100) : undefined,
      notes: body.notes || undefined,
      idType: body.idType || undefined,
      idNumber: body.idNumber || undefined,
      idConsent: Boolean(body.idConsent),
      nationality: body.nationality || undefined,
      city: body.city || undefined,
      vehicleNumber: body.vehicleNumber || undefined,
      idOverrideReason: body.idOverrideReason || undefined,
      existingGuestId: body.existingGuestId || undefined,
      idImageData: body.idImageData || undefined,
      advanceAmountRs: Number(body.advanceAmountRs) || undefined,
      advanceMethod: body.advanceMethod || undefined,
      autoCheckIn,
    }, session.name);

    const hotel = await repo.hotelById(session.hotelId);
    const origin = new URL(req.url).origin;
    if (hotel && autoCheckIn) {
      await sendCheckInWelcome(hotel, reservation, guest.name, guest.phone, room.number, origin);
    } else if (hotel && body.sendSelfCheckIn) {
      await sendSelfCheckInInvite(hotel, reservation, guest.name, guest.phone, room.number, origin);
    }

    return NextResponse.json({
      ok: true,
      reservationId: reservation.id,
      portalUrl: stayPortalPath(reservation.id),
      message: autoCheckIn
        ? `Checked in — Room ${room.number}. Welcome WhatsApp logged.`
        : `Booking created — Room ${room.number} assigned.`,
    });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Failed." }, { status: 400 });
  }
}
