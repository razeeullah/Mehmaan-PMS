import { NextResponse } from "next/server";
import { ensureSeed } from "@/lib/seed";
import { repo } from "@/lib/db";
import { isRoomAvailable } from "@/lib/core";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const checkIn = searchParams.get("checkIn") || "";
  const checkOut = searchParams.get("checkOut") || "";
  if (!checkIn || !checkOut || checkOut <= checkIn) {
    return NextResponse.json({ error: "Invalid dates." }, { status: 400 });
  }
  const hotel = await ensureSeed();
  const roomTypes = await repo.roomTypes(hotel.id);
  const rooms = (await repo.rooms(hotel.id)).filter((r) => r.maintenance === 0);
  const active = (await repo.reservations(hotel.id))
    .filter((r) => ["confirmed", "checked_in"].includes(r.status))
    .map((r) => ({ ...r, charges: [], payments: [] }));

  const availability = roomTypes.map((rt) => {
    const freeCount = rooms
      .filter((r) => r.roomTypeId === rt.id && isRoomAvailable(active, r.id, checkIn, checkOut))
      .length;
    return { roomTypeId: rt.id, available: freeCount };
  });

  return NextResponse.json(
    { availability },
    { headers: { "Cache-Control": "public, max-age=5, stale-while-revalidate=15" } }
  );
}
