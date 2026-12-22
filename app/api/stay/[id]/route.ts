import { NextResponse } from "next/server";
import { newId, nowISO, repo } from "@/lib/db";
import { audit } from "@/lib/data";
import { encryptIdNumber, verifyStayToken } from "@/lib/crypto";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  if (body.token && !verifyStayToken(id, String(body.token))) {
    return NextResponse.json({ error: "Invalid stay token." }, { status: 403 });
  }

  const reservation = await repo.reservationPublicById(id);
  if (!reservation || reservation.status === "cancelled") {
    return NextResponse.json({ error: "Active reservation not found." }, { status: 404 });
  }
  const guest = await repo.guestById(reservation.guestId);
  const room = await repo.roomById(reservation.hotelId, reservation.roomId);
  if (!guest || !room) {
    return NextResponse.json({ error: "Reservation record incomplete." }, { status: 404 });
  }

  if (body.action === "checkin_details") {
    const email = body.email ? String(body.email).trim() : null;
    const idType = body.idType ? String(body.idType).trim() : "CNIC";
    const rawId = body.idNumber ? String(body.idNumber).trim() : null;
    const encryptedId = rawId ? encryptIdNumber(rawId) : guest.idNumber ?? null;
    const notes = body.notes ? String(body.notes).trim() : reservation.notes || "";
    await repo.updateGuestDetails(guest.id, email, idType, encryptedId);
    if (notes) await repo.setReservationNotes(reservation.id, notes);
    await audit(reservation.hotelId, { name: guest.name }, `Guest self-check-in details updated (Room ${room.number})`);
    return NextResponse.json({ ok: true, message: "Check-in details saved (ID encrypted). Thank you!" });
  }

  if (body.action === "request") {
    const item = String(body.item || "").trim();
    const details = body.details ? String(body.details).trim() : null;
    if (!item) return NextResponse.json({ error: "Select a request." }, { status: 400 });
    const assignedRole = /food|tea|coffee|late checkout|pickup/i.test(item) ? "FRONT_DESK" : "HOUSEKEEPING";
    const ts = nowISO();
    await repo.insertGuestTask({
      id: newId(),
      hotelId: reservation.hotelId,
      reservationId: reservation.id,
      roomNumber: room.number,
      guestName: guest.name,
      category: item,
      details,
      status: "pending",
      assignedRole,
      createdAt: ts,
      updatedAt: ts,
    });
    const existing = reservation.notes ? reservation.notes + " | " : "";
    await repo.setReservationNotes(reservation.id, `${existing}Request: ${item}`);
    await audit(reservation.hotelId, { name: guest.name }, `Guest request (Room ${room.number}): ${item}`);
    return NextResponse.json({ ok: true, message: `Request sent to ${assignedRole.replace("_", " ").toLowerCase()}: ${item}` });
  }

  return NextResponse.json({ error: "Invalid action." }, { status: 400 });
}
