import { NextResponse } from "next/server";
import { getPublicAvailability } from "@/lib/direct-booking";
import { apiError, authenticateApiKey } from "@/lib/open-api";

export async function GET(req: Request) {
  const auth = await authenticateApiKey(req, "read");
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(req.url);
  const checkIn = searchParams.get("checkIn") || "";
  const checkOut = searchParams.get("checkOut") || "";
  if (!checkIn || !checkOut || checkOut <= checkIn) {
    return apiError(400, "invalid_dates", "Provide valid checkIn and checkOut (YYYY-MM-DD, checkOut > checkIn).");
  }

  const availability = await getPublicAvailability(auth.key.hotelId, checkIn, checkOut);
  return NextResponse.json({ checkIn, checkOut, data: availability });
}
