import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { repo } from "@/lib/db";
import { audit } from "@/lib/data";
import { decryptIdNumber } from "@/lib/crypto";

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session || !["OWNER", "MANAGER", "FRONT_DESK"].includes(session.role)) {
    return NextResponse.json({ error: "Not authorized to view guest ID numbers." }, { status: 403 });
  }
  const { id } = await params;
  const guest = await repo.guestById(id);
  if (!guest || guest.hotelId !== session.hotelId) {
    return NextResponse.json({ error: "Guest not found." }, { status: 404 });
  }
  const plainId = decryptIdNumber(guest.idNumber);
  await audit(session.hotelId, session, `Guest ID revealed for ${guest.name} (${guest.idType || "ID"})`);
  return NextResponse.json({ ok: true, idNumber: plainId || "" });
}
