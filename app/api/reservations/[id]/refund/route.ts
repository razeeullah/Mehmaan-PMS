import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { newId, repo } from "@/lib/db";
import { audit } from "@/lib/data";
import { money, toPaisa } from "@/lib/core";
import { siteConfig } from "@/lib/site-config";
import { assertBusinessDateWritable, getHotelBusinessDate } from "@/lib/night-audit";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session || session.role === "HOUSEKEEPING") {
    return NextResponse.json({ error: "Not authorized." }, { status: 403 });
  }
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const amountPaisa = toPaisa(Number(body.amountRs));
  const method = String(body.method || "Cash").trim();
  const reason = String(body.reason || "").trim();
  const paymentId = body.paymentId ? String(body.paymentId) : null;

  if (!amountPaisa || amountPaisa <= 0) {
    return NextResponse.json({ error: "Enter a valid refund amount." }, { status: 400 });
  }
  if (!reason) {
    return NextResponse.json({ error: "A refund reason is required." }, { status: 400 });
  }

  if (
    !["OWNER", "MANAGER"].includes(session.role) &&
    amountPaisa > siteConfig.frontDeskRefundLimitPaisa
  ) {
    return NextResponse.json(
      {
        error: `Refunds above ${money(siteConfig.frontDeskRefundLimitPaisa)} require Owner or Manager approval.`,
      },
      { status: 403 }
    );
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

  const reference = `Refund: ${reason}${paymentId ? ` (ref ${paymentId.slice(0, 8)})` : ""}`;
  await repo.insertPayment({
    id: newId(),
    hotelId: session.hotelId,
    reservationId: id,
    method,
    amount: -amountPaisa,
    reference,
    businessDate: targetDate,
    createdById: session.userId,
  });

  await audit(
    session.hotelId,
    session,
    `Refund -${money(amountPaisa)} (${method}) for ${guest?.name} — Reason: ${reason}`
  );

  return NextResponse.json({ ok: true, message: `Refund of ${money(amountPaisa)} recorded.` });
}
