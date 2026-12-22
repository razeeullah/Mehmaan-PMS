import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { newId, nowISO, repo } from "@/lib/db";
import { audit } from "@/lib/data";

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Not authorized." }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const action = String(body.action || "create");

  if (action === "create") {
    const roomId = body.roomId ? String(body.roomId) : null;
    let roomNumber = String(body.roomNumber || "").trim();
    if (roomId) {
      const rm = await repo.roomById(session.hotelId, roomId);
      if (rm) roomNumber = rm.number;
    }
    const item = String(body.item || "").trim();
    const notes = body.notes ? String(body.notes).trim() : null;
    const photoData = body.photoData ? String(body.photoData).slice(0, 350000) : null;
    const foundByName = String(body.foundByName || session.name || "Staff").trim();

    if (!roomNumber || !item) {
      return NextResponse.json({ error: "Room number and item description are required." }, { status: 400 });
    }
    const now = nowISO();
    const row = {
      id: newId(),
      hotelId: session.hotelId,
      roomId,
      roomNumber,
      item,
      notes,
      photoData,
      foundByName,
      status: "found",
      claimedBy: null,
      createdAt: now,
      updatedAt: now,
    };
    await repo.insertLostFoundItem(row);
    await audit(session.hotelId, session, `Lost & Found logged: "${item}" in Room ${roomNumber} by ${foundByName}`);
    return NextResponse.json({ ok: true, id: row.id });
  }

  if (action === "claim") {
    if (session.role === "HOUSEKEEPING") {
      return NextResponse.json({ error: "Only Manager or Front Desk can mark items claimed/returned." }, { status: 403 });
    }
    const id = String(body.id || "");
    const status = ["claimed", "returned"].includes(body.status) ? String(body.status) : "claimed";
    const claimedBy = String(body.claimedBy || "Guest").trim();
    await repo.updateLostFoundStatus(session.hotelId, id, status, claimedBy);
    await audit(session.hotelId, session, `Lost & Found item ${id.slice(0, 8)} marked ${status} (${claimedBy})`);
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unknown lost & found action." }, { status: 400 });
}
