import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { newId, nowISO, repo } from "@/lib/db";
import { audit } from "@/lib/data";

const VALID_STATUSES = ["dirty", "cleaning", "clean", "inspected"];

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Not authorized." }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const roomId = String(body.roomId || "");
  const status = String(body.status || "");
  const staffId = body.staffId ? String(body.staffId) : null;
  const staffName = String(body.staffName || session.name || "Staff").trim();

  if (!VALID_STATUSES.includes(status)) {
    return NextResponse.json({ error: "Invalid housekeeping status." }, { status: 400 });
  }
  if (status === "inspected" && session.role === "HOUSEKEEPING") {
    return NextResponse.json(
      { error: "Only Front Desk, Manager, or Owner can mark a room Inspected." },
      { status: 403 }
    );
  }

  const room = await repo.roomById(session.hotelId, roomId);
  if (!room) return NextResponse.json({ error: "Room not found." }, { status: 404 });

  const now = nowISO();
  const fromStatus = room.housekeeping;
  let turnaroundMinutes: number | null = null;

  if (status === "dirty") {
    await repo.setHousekeeping(roomId, "dirty", now);
  } else if (status === "clean") {
    if (room.hkDirtyAt) {
      const diffMs = new Date(now).getTime() - new Date(room.hkDirtyAt).getTime();
      if (Number.isFinite(diffMs) && diffMs >= 0) {
        turnaroundMinutes = Math.round(diffMs / 60000);
      }
    }
    await repo.setHousekeeping(roomId, "clean", undefined, now);
  } else {
    await repo.setHousekeeping(roomId, status);
  }

  await repo.insertHkLog({
    id: newId(),
    hotelId: session.hotelId,
    roomId,
    roomNumber: room.number,
    staffId,
    staffName,
    fromStatus,
    toStatus: status,
    turnaroundMinutes,
    createdAt: now,
  });

  await audit(
    session.hotelId,
    session,
    `Room ${room.number} ${fromStatus} → ${status} by ${staffName}${
      turnaroundMinutes != null ? ` (${turnaroundMinutes} min)` : ""
    }`
  );

  return NextResponse.json({ ok: true, turnaroundMinutes });
}
