import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { repo } from "@/lib/db";
import { audit, createBooking } from "@/lib/data";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session || session.role === "HOUSEKEEPING") {
    return NextResponse.json({ error: "Not authorized." }, { status: 403 });
  }
  const { id } = await params;
  const conflict = await repo.syncConflictById(session.hotelId, id);
  if (!conflict || conflict.status !== "open") {
    return NextResponse.json({ error: "Open conflict not found." }, { status: 404 });
  }

  const body = await req.json().catch(() => ({}));
  if (body.action === "cancel") {
    const reason = String(body.reason || "").trim();
    if (!reason) return NextResponse.json({ error: "Cancellation reason is required." }, { status: 400 });
    await repo.resolveSyncConflict(session.hotelId, id);
    await audit(session.hotelId, session, `Sync conflict cancelled (${conflict.summary}) — Reason: ${reason}`);
    return NextResponse.json({ ok: true, message: "Conflict cancelled and logged." });
  }

  if (body.action === "reassign") {
    const targetRoomId = String(body.targetRoomId || "");
    const p = JSON.parse(conflict.payloadJson || "{}");
    const targetRoom = await repo.roomById(session.hotelId, targetRoomId);
    if (!targetRoom) return NextResponse.json({ error: "Target room not found." }, { status: 404 });

    const { room } = await createBooking(
      session.hotelId,
      {
        guestName: String(p.guestName || "Guest"),
        phone: String(p.phone || ""),
        checkIn: String(p.checkIn || ""),
        checkOut: String(p.checkOut || ""),
        roomTypeId: targetRoom.roomTypeId,
        roomId: targetRoom.id,
        guests: Number(p.guests || 2),
        source: String(p.source || "Walk-in (Conflict Reassigned)"),
        advanceAmountRs: Number(p.advanceAmountRs || 0),
        advanceMethod: p.advanceMethod ? String(p.advanceMethod) : undefined,
        autoCheckIn: Boolean(p.autoCheckIn),
      },
      session.name
    );
    await repo.resolveSyncConflict(session.hotelId, id);
    await audit(session.hotelId, session, `Sync conflict resolved: reassigned ${p.guestName} to Room ${room.number}`);
    return NextResponse.json({ ok: true, message: `Reassigned to Room ${room.number}.` });
  }

  return NextResponse.json({ error: "Invalid action." }, { status: 400 });
}
