import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { repo } from "@/lib/db";
import { audit } from "@/lib/data";
import { folioTotals } from "@/lib/core";
import { sendCheckInWelcome, sendCheckoutSummary } from "@/lib/whatsapp";
import { dispatchHotelWebhook } from "@/lib/open-api";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session || session.role === "HOUSEKEEPING") {
    return NextResponse.json({ error: "Not authorized." }, { status: 403 });
  }
  const { id } = await params;
  const { action } = await req.json().catch(() => ({}));
  const reservation = await repo.reservationById(session.hotelId, id);
  if (!reservation) return NextResponse.json({ error: "Reservation not found." }, { status: 404 });
  const guest = await repo.guestById(reservation.guestId);
  const room = await repo.roomById(session.hotelId, reservation.roomId);
  const hotel = await repo.hotelById(session.hotelId);
  const origin = new URL(req.url).origin;

  if (action === "checkin" && reservation.status === "confirmed") {
    await repo.setReservationStatus(id, "checked_in");
    await repo.setReservationCheckTimes(id, "checkInAt", new Date().toISOString());
    await audit(session.hotelId, session, `${guest?.name} checked in (Room ${room?.number})`);
    await dispatchHotelWebhook(session.hotelId, "reservation.checkin", { reservationId: id, roomId: reservation.roomId });
    if (hotel && guest && room) {
      await sendCheckInWelcome(hotel, reservation, guest.name, guest.phone, room.number, origin);
    }
  } else if (action === "checkout" && reservation.status === "checked_in") {
    const now = new Date().toISOString();
    await repo.setReservationStatus(id, "checked_out");
    await repo.setReservationCheckTimes(id, "checkOutAt", now);
    await repo.setHousekeeping(reservation.roomId, "dirty", now);
    await audit(session.hotelId, session, `${guest?.name} checked out (Room ${room?.number})`);
    await dispatchHotelWebhook(session.hotelId, "reservation.checkout", { reservationId: id, roomId: reservation.roomId });
    if (hotel && guest && room) {
      const allCharges = (await repo.charges(session.hotelId)).filter((c) => c.reservationId === id);
      const allPayments = (await repo.payments(session.hotelId)).filter((p) => p.reservationId === id);
      const { charges, paid, balance } = folioTotals({ ...reservation, charges: allCharges, payments: allPayments });
      await sendCheckoutSummary(hotel, reservation, guest.name, guest.phone, room.number, charges, paid, balance, origin);
    }
  } else if (action === "cancel" && reservation.status === "confirmed") {
    await repo.setReservationStatus(id, "cancelled");
    await audit(session.hotelId, session, `Booking cancelled: ${guest?.name}`);
    await dispatchHotelWebhook(session.hotelId, "reservation.cancelled", { reservationId: id });
  } else {
    return NextResponse.json({ error: "That action is not valid for this booking." }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
