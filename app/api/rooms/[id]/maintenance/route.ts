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
  const { maintenance } = await req.json().catch(() => ({}));
  if (typeof maintenance !== "boolean") {
    return NextResponse.json({ error: "Invalid maintenance flag." }, { status: 400 });
  }
  const room = await repo.roomById(session.hotelId, id);
  if (!room) return NextResponse.json({ error: "Room not found." }, { status: 404 });
  await repo.setRoomMaintenance(id, maintenance ? 1 : 0);
  await audit(session.hotelId, session, `Room ${room.number} ${maintenance ? "marked Out of Order (Maintenance)" : "restored to service"}`);
  return NextResponse.json({ ok: true });
}
