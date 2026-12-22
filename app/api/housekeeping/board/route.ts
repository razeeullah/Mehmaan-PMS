import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { buildHousekeepingBoard } from "@/lib/housekeeping";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Not authorized." }, { status: 401 });
  const board = await buildHousekeepingBoard(session.hotelId);
  return NextResponse.json({ board });
}
