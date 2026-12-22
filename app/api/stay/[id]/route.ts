import { NextResponse } from "next/server";
import { repo } from "@/lib/db";
import { audit } from "@/lib/data";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const reservation = await repo.reservationPublicById(id);
  if (!reservation || reservation.status === "cancelled") {
    return NextResponse.json({ error: "Active reservation not found." }, { status: 404 });
  }
  const guest = await repo.guestById(reservation.guestId);
  const room = await repo.roomById(reservation.hotelId, reservation.roomId);
  if (!guest || !room) {
    return NextResponse.json({ error: "Reservation record incomplete." }, { status: 404 });
  }

  const body = await req.json().catch(() => ({}));

  if (body.action === "checkin_details") {
    const email = body.email ? String(body.email).trim() : null;
    const idType = body.idType ? String(body.idType).trim() : "CNIC";
    const idNumber = body.idNumber ? String(body.idNumber).trim() : null;
    const notes = body.notes ? String(body.notes).trim() : reservation.notes || "";
    await repo.updateGuestDetails(guest.id, email, idType, idNumber);
    if (notes) await repo.setReservationNotes(reservation.id, notes);
    await audit(reservation.hotelId, { name: guest.name }, `Guest self-check-in details updated (Room ${room.number})`);
    return NextResponse.json({ ok: true, message: "Check-in details saved. Thank you!" });
  }

  if (body.action === "request") {
    const item = String(body.item || "").trim();
    if (!item) return NextResponse.json({ error: "Select a request." }, { status: 400 });
    const existing = reservation.notes ? reservation.notes + " | " : "";
    await repo.setReservationNotes(reservation.id, `${existing}Request: ${item}`);
    await audit(reservation.hotelId, { name: guest.name }, `Guest request (Room ${room.number}): ${item}`);
    return NextResponse.json({ ok: true, message: `Request sent to front desk: ${item}` });
  }

  return NextResponse.json({ error: "Invalid action." }, { status: 400 });
}
