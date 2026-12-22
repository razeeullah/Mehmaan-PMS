import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { repo } from "@/lib/db";
import { audit } from "@/lib/data";
import { money } from "@/lib/core";

export async function POST(req: Request) {
  const session = await getSession();
  if (!session || !["OWNER", "MANAGER"].includes(session.role)) {
    return NextResponse.json({ error: "Only Owner or Manager can update room rates." }, { status: 403 });
  }
  const { roomTypeId, baseRatePaisa } = await req.json().catch(() => ({}));
  const rate = Math.round(Number(baseRatePaisa));
  if (!roomTypeId || !rate || rate <= 0) {
    return NextResponse.json({ error: "Invalid room type or rate." }, { status: 400 });
  }
  const roomType = await repo.roomTypeById(session.hotelId, roomTypeId);
  if (!roomType) return NextResponse.json({ error: "Room type not found." }, { status: 404 });
  await repo.setRoomTypeRate(session.hotelId, roomTypeId, rate);
  await audit(session.hotelId, session, `Rate updated: ${roomType.name} ${money(roomType.baseRate)} → ${money(rate)}/night`);
  return NextResponse.json({ ok: true });
}
