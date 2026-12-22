import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { repo } from "@/lib/db";
import { audit } from "@/lib/data";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Not authorized." }, { status: 403 });
  const { id } = await params;
  const { status } = await req.json().catch(() => ({}));
  if (!["dirty", "cleaning", "clean", "inspected"].includes(status)) {
    return NextResponse.json({ error: "Invalid housekeeping status." }, { status: 400 });
  }
  if (status === "inspected" && session.role === "HOUSEKEEPING") {
    return NextResponse.json({ error: "Supervisor or Front Desk must inspect room." }, { status: 403 });
  }
  const room = await repo.roomById(session.hotelId, id);
  if (!room) return NextResponse.json({ error: "Room not found." }, { status: 404 });
  await repo.setHousekeeping(id, status);
  await audit(session.hotelId, session, `Room ${room.number} marked ${status}`);
  return NextResponse.json({ ok: true });
}
