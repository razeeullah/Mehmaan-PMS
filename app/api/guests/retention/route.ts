import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { repo } from "@/lib/db";
import { audit } from "@/lib/data";
import { addDays, todayISO } from "@/lib/core";

export async function POST() {
  const session = await getSession();
  if (!session || !["OWNER", "MANAGER"].includes(session.role)) {
    return NextResponse.json({ error: "Only Owner or Manager can purge expired guest IDs." }, { status: 403 });
  }
  const hotel = await repo.hotelById(session.hotelId);
  const days = hotel?.idRetentionDays ?? 90;
  const cutoff = addDays(todayISO(), -days);
  await repo.purgeExpiredGuestIds(session.hotelId, cutoff);
  await audit(session.hotelId, session, `Purged guest IDs older than ${days} days (checkout < ${cutoff})`);
  return NextResponse.json({ ok: true, message: `Purged guest ID numbers checked out before ${cutoff}.` });
}
