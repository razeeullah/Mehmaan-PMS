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
  const reservation = repo.reservationById(session.hotelId, id);
  if (!reservation) return NextResponse.json({ error: "Reservation not found." }, { status: 404 });
  const guest = repo.guestById(reservation.guestId);
  const room = repo.roomById(session.hotelId, reservation.roomId);

  if (action === "checkin" && reservation.status === "confirmed") {
    repo.setReservationStatus(id, "checked_in");
    audit(session.hotelId, session, `${guest?.name} checked in (Room ${room?.number})`);
  } else if (action === "checkout" && reservation.status === "checked_in") {
    repo.setReservationStatus(id, "checked_out");
    repo.setHousekeeping(reservation.roomId, "dirty");
    audit(session.hotelId, session, `${guest?.name} checked out (Room ${room?.number})`);
  } else if (action === "cancel" && reservation.status === "confirmed") {
    repo.setReservationStatus(id, "cancelled");
    audit(session.hotelId, session, `Booking cancelled: ${guest?.name}`);
  } else {
    return NextResponse.json({ error: "That action is not valid for this booking." }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
