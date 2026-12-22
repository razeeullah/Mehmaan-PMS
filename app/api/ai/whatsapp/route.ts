import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getHotelState } from "@/lib/data";
import { todayISO, whatsappDraft } from "@/lib/core";

export async function POST(req: Request) {
  const session = await getSession();
  if (!session || session.role === "HOUSEKEEPING") {
    return NextResponse.json({ error: "Not authorized." }, { status: 403 });
  }
  const { message } = await req.json().catch(() => ({}));
  const { hotel, roomTypes, rooms, reservations } = await getHotelState(session.hotelId);
  const draft = whatsappDraft(hotel, roomTypes, rooms, reservations, String(message || ""), todayISO());
  return NextResponse.json({ draft });
}
