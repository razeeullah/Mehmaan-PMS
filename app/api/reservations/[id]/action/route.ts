import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { repo } from "@/lib/db";
import { audit } from "@/lib/data";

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

  if (action === "checkin" && reservation.status === "confirmed") {
    await repo.setReservationStatus(id, "checked_in");
    await audit(session.hotelId, session, `${guest?.name} checked in (Room ${room?.number})`);
  } else if (action === "checkout" && reservation.status === "checked_in") {
    await repo.setReservationStatus(id, "checked_out");
    await repo.setHousekeeping(reservation.roomId, "dirty");
    await audit(session.hotelId, session, `${guest?.name} checked out (Room ${room?.number})`);
  } else if (action === "cancel" && reservation.status === "confirmed") {
    await repo.setReservationStatus(id, "cancelled");
    await audit(session.hotelId, session, `Booking cancelled: ${guest?.name}`);
  } else {
    return NextResponse.json({ error: "That action is not valid for this booking." }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
