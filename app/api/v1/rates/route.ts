import { NextResponse } from "next/server";
import { repo } from "@/lib/db";
import { authenticateApiKey } from "@/lib/open-api";

export async function GET(req: Request) {
  const auth = await authenticateApiKey(req, "read");
  if (!auth.ok) return auth.response;

  const roomTypes = await repo.roomTypes(auth.key.hotelId);
  return NextResponse.json({
    data: roomTypes.map((rt) => ({
      id: rt.id,
      name: rt.name,
      baseRatePaisa: rt.baseRate,
      capacity: rt.capacity,
    })),
  });
}
