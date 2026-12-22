import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { newId, repo } from "@/lib/db";
import { audit } from "@/lib/data";
import { money, toPaisa } from "@/lib/core";
import { assertBusinessDateWritable, getHotelBusinessDate } from "@/lib/night-audit";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session || session.role === "HOUSEKEEPING") {
    return NextResponse.json({ error: "Not authorized." }, { status: 403 });
  }
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const rawSplits = Array.isArray(body.splits) ? body.splits : [];
  const splits = rawSplits
    .map((s: { method?: unknown; amountRs?: unknown }) => ({
      method: String(s.method || "Cash").trim(),
      amountPaisa: toPaisa(Number(s.amountRs)),
    }))
    .filter((s: { amountPaisa: number }) => s.amountPaisa > 0);

  if (splits.length === 0) {
    return NextResponse.json({ error: "Enter at least one valid payment split." }, { status: 400 });
  }

  const reservation = await repo.reservationById(session.hotelId, id);
  if (!reservation) return NextResponse.json({ error: "Reservation not found." }, { status: 404 });
  const hotel = await repo.hotelById(session.hotelId);
  const targetDate = body.businessDate ? String(body.businessDate) : (hotel ? getHotelBusinessDate(hotel) : undefined);
  if (targetDate) {
    const lockCheck = await assertBusinessDateWritable(session.hotelId, targetDate, session, body.overrideReason);
    if (!lockCheck.ok) {
      return NextResponse.json({ error: lockCheck.error }, { status: lockCheck.status });
    }
  }
  const guest = await repo.guestById(reservation.guestId);

  let totalPaisa = 0;
  for (const s of splits) {
    totalPaisa += s.amountPaisa;
    await repo.insertPayment({
      id: newId(),
      hotelId: session.hotelId,
      reservationId: id,
      method: s.method,
      amount: s.amountPaisa,
      reference: "Split payment",
      businessDate: targetDate,
      createdById: session.userId,
    });
  }

  const summary = splits.map((s: { method: string; amountPaisa: number }) => `${s.method} ${money(s.amountPaisa)}`).join(" + ");
  await audit(
    session.hotelId,
    session,
    `Split payment ${money(totalPaisa)} (${summary}) recorded for ${guest?.name}`
  );

  return NextResponse.json({ ok: true, message: `Split payment of ${money(totalPaisa)} recorded.` });
}
