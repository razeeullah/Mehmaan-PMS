import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getHotelState } from "@/lib/data";
import { repo } from "@/lib/db";
import { computeNightAuditPreview, parseNightAuditConfig } from "@/lib/night-audit";

export async function GET(req: Request) {
  const session = await getSession();
  if (!session || session.role === "HOUSEKEEPING") {
    return NextResponse.json({ error: "Not authorized for Night Audit." }, { status: 403 });
  }

  const state = await getHotelState(session.hotelId);
  if (!state.hotel) {
    return NextResponse.json({ error: "Hotel not found." }, { status: 404 });
  }

  const cfg = parseNightAuditConfig(state.hotel.nightAuditConfigJson);
  if (session.role === "FRONT_DESK" && !cfg.allowFrontDeskAudit) {
    return NextResponse.json({ error: "Front Desk is not permitted to run Night Audit in hotel settings." }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const targetDate = searchParams.get("date") || undefined;

  const [allCharges, allPayments, otaDrafts, pastAudits] = await Promise.all([
    repo.charges(session.hotelId),
    repo.payments(session.hotelId),
    repo.otaDrafts(session.hotelId),
    repo.nightAudits(session.hotelId),
  ]);

  const preview = computeNightAuditPreview(
    state.hotel,
    state.rooms,
    state.reservations,
    allCharges,
    allPayments,
    otaDrafts,
    pastAudits,
    targetDate
  );

  return NextResponse.json({ preview });
}
