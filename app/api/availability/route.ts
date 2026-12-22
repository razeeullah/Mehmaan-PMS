import { NextResponse } from "next/server";
import { ensureSeed } from "@/lib/seed";
import { repo } from "@/lib/db";
import { getPublicAvailability } from "@/lib/direct-booking";

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const checkIn = searchParams.get("checkIn") || "";
  const checkOut = searchParams.get("checkOut") || "";
  const hotelSlug = searchParams.get("hotelSlug") || "";

  if (!checkIn || !checkOut || checkOut <= checkIn) {
    return NextResponse.json({ error: "Invalid dates." }, { status: 400 });
  }

  const hotel = hotelSlug ? await repo.hotelBySlug(hotelSlug) : await ensureSeed();
  if (!hotel) {
    return NextResponse.json({ error: "Hotel not found." }, { status: 404 });
  }

  const availability = await getPublicAvailability(hotel.id, checkIn, checkOut);
  return NextResponse.json(
    { availability },
    { headers: { "Cache-Control": "public, max-age=5, stale-while-revalidate=15" } }
  );
}
