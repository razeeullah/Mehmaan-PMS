import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { repo } from "@/lib/db";
import { audit } from "@/lib/data";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Not authorized." }, { status: 403 });
  const { id } = await params;
  const { status } = await req.json().catch(() => ({}));
  if (!["pending", "in_progress", "done"].includes(status)) {
    return NextResponse.json({ error: "Invalid task status." }, { status: 400 });
  }
  await repo.updateGuestTaskStatus(session.hotelId, id, status);
  await audit(session.hotelId, session, `Guest task marked ${status}`);
  return NextResponse.json({ ok: true });
}
