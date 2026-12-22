import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { repo } from "@/lib/db";
import { audit } from "@/lib/data";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session || session.role === "HOUSEKEEPING") {
    return NextResponse.json({ error: "Not authorized." }, { status: 403 });
  }
  const { id } = await params;
  const { vip } = await req.json().catch(() => ({}));
  if (typeof vip !== "boolean") {
    return NextResponse.json({ error: "Invalid VIP flag." }, { status: 400 });
  }
  const guest = await repo.guestById(id);
  if (!guest || guest.hotelId !== session.hotelId) {
    return NextResponse.json({ error: "Guest not found." }, { status: 404 });
  }
  await repo.setGuestVip(session.hotelId, id, vip ? 1 : 0);
  await audit(session.hotelId, session, `Guest ${guest.name} ${vip ? "marked VIP" : "removed from VIP"}`);
  return NextResponse.json({ ok: true });
}
