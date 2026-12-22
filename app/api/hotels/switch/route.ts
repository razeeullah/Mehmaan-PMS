import { NextResponse } from "next/server";
import { createSession, getSession } from "@/lib/auth";
import { repo } from "@/lib/db";
import { audit } from "@/lib/data";

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Not authorized." }, { status: 401 });
  const { hotelId } = await req.json().catch(() => ({}));
  const memberships = await repo.userHotels(session.userId);
  const match = memberships.find((m) => m.hotelId === hotelId);
  if (!match) {
    return NextResponse.json({ error: "You do not have access to that property." }, { status: 403 });
  }
  await createSession({
    userId: session.userId,
    hotelId: match.hotelId,
    name: session.name,
    email: session.email,
    role: match.role,
  });
  await audit(match.hotelId, session, `Switched active property to ${match.hotelName}`);
  return NextResponse.json({ ok: true });
}
