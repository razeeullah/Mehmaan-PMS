import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { repo } from "@/lib/db";
import { audit } from "@/lib/data";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session || !["OWNER", "MANAGER", "FRONT_DESK"].includes(session.role)) {
    return NextResponse.json({ error: "Not authorized to view guest ID images." }, { status: 403 });
  }
  const { id } = await params;
  const guest = await repo.guestById(id);
  if (!guest || guest.hotelId !== session.hotelId) {
    return NextResponse.json({ error: "Guest not found." }, { status: 404 });
  }
  if (!guest.idImageData) {
    return NextResponse.json({ error: "No ID image stored for this guest." }, { status: 404 });
  }
  await audit(session.hotelId, session, `Guest ID image viewed for ${guest.name}`);
  return NextResponse.json({ ok: true, idImageData: guest.idImageData });
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session || !["OWNER", "MANAGER", "FRONT_DESK"].includes(session.role)) {
    return NextResponse.json({ error: "Not authorized." }, { status: 403 });
  }
  const { id } = await params;
  const guest = await repo.guestById(id);
  if (!guest || guest.hotelId !== session.hotelId) {
    return NextResponse.json({ error: "Guest not found." }, { status: 404 });
  }
  const body = await req.json().catch(() => ({}));
  const idImageData = String(body.idImageData || "");
  if (!idImageData.startsWith("data:image/")) {
    return NextResponse.json({ error: "Invalid image data." }, { status: 400 });
  }
  if (idImageData.length > 500_000) {
    return NextResponse.json({ error: "Compressed image exceeds 500 KB limit." }, { status: 400 });
  }
  await repo.setGuestIdImage(session.hotelId, id, idImageData);
  await audit(session.hotelId, session, `Guest ID photo uploaded for ${guest.name}`);
  return NextResponse.json({ ok: true });
}
