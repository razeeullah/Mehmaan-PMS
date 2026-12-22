import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { buildUnifiedInbox } from "@/lib/whatsapp-journey";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getSession();
  if (!session || session.role === "HOUSEKEEPING") {
    return NextResponse.json({ error: "Not authorized." }, { status: 403 });
  }
  const inbox = await buildUnifiedInbox(session.hotelId);
  return NextResponse.json({ inbox });
}
