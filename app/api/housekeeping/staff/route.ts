import { NextResponse } from "next/server";
import { getSession, hashPassword, verifyPassword } from "@/lib/auth";
import { newId, nowISO, repo } from "@/lib/db";
import { audit } from "@/lib/data";

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Not authorized." }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const action = String(body.action || "");

  if (action === "create") {
    if (session.role === "HOUSEKEEPING") {
      return NextResponse.json({ error: "Only Manager or Front Desk can add housekeeping staff." }, { status: 403 });
    }
    const name = String(body.name || "").trim();
    const pin = String(body.pin || "").trim();
    if (!name || !/^\d{4,6}$/.test(pin)) {
      return NextResponse.json({ error: "Enter staff name and a 4–6 digit PIN." }, { status: 400 });
    }
    const row = {
      id: newId(),
      hotelId: session.hotelId,
      name,
      pinHash: hashPassword(pin),
      active: 1,
      createdAt: nowISO(),
    };
    await repo.insertHkStaff(row);
    await audit(session.hotelId, session, `Housekeeping staff added: ${name}`);
    return NextResponse.json({ ok: true, staff: { id: row.id, name: row.name } });
  }

  if (action === "verify_pin") {
    const staffId = String(body.staffId || "");
    const pin = String(body.pin || "").trim();
    const staff = await repo.hkStaffById(session.hotelId, staffId);
    if (!staff || !verifyPassword(pin, staff.pinHash)) {
      return NextResponse.json({ error: "Invalid staff PIN." }, { status: 401 });
    }
    return NextResponse.json({ ok: true, staff: { id: staff.id, name: staff.name } });
  }

  if (action === "assign") {
    if (session.role === "HOUSEKEEPING") {
      return NextResponse.json({ error: "Only Manager or Front Desk can assign rooms." }, { status: 403 });
    }
    const roomId = String(body.roomId || "");
    const room = await repo.roomById(session.hotelId, roomId);
    if (!room) return NextResponse.json({ error: "Room not found." }, { status: 404 });

    const staffId = body.staffId ? String(body.staffId) : null;
    let staffName: string | null = null;
    if (staffId) {
      const s = await repo.hkStaffById(session.hotelId, staffId);
      if (!s) return NextResponse.json({ error: "Staff member not found." }, { status: 404 });
      staffName = s.name;
    }
    await repo.setRoomAssignee(session.hotelId, roomId, staffId, staffName);
    await audit(
      session.hotelId,
      session,
      staffName ? `Room ${room.number} assigned to ${staffName}` : `Room ${room.number} returned to shared pool`
    );
    return NextResponse.json({ ok: true });
  }

  if (action === "claim") {
    const roomId = String(body.roomId || "");
    const room = await repo.roomById(session.hotelId, roomId);
    if (!room) return NextResponse.json({ error: "Room not found." }, { status: 404 });
    const staffId = body.staffId ? String(body.staffId) : session.userId;
    const staffName = String(body.staffName || session.name || "Staff").trim();
    await repo.setRoomAssignee(session.hotelId, roomId, staffId, staffName);
    await audit(session.hotelId, session, `Room ${room.number} claimed by ${staffName}`);
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unknown staff action." }, { status: 400 });
}
