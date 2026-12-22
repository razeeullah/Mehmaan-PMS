import { NextResponse } from "next/server";
import { repo } from "@/lib/db";
import { authenticateApiKey, paginate } from "@/lib/open-api";

export async function GET(req: Request) {
  const auth = await authenticateApiKey(req, "read");
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(req.url);
  const [rooms, roomTypes] = await Promise.all([
    repo.rooms(auth.key.hotelId),
    repo.roomTypes(auth.key.hotelId),
  ]);
  const rtMap = new Map(roomTypes.map((rt) => [rt.id, rt.name]));

  const rows = rooms.map((r) => ({
    id: r.id,
    number: r.number,
    floor: r.floor,
    roomTypeId: r.roomTypeId,
    roomTypeName: rtMap.get(r.roomTypeId) || "",
    housekeeping: r.housekeeping,
    maintenance: Boolean(r.maintenance),
  }));

  return NextResponse.json(paginate(rows, searchParams));
}
