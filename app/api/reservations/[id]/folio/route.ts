import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { repo, newId } from "@/lib/db";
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
  const amount = toPaisa(Number(body.amount));
  if (!amount || amount <= 0) return NextResponse.json({ error: "Enter a valid amount." }, { status: 400 });

  const reservation = await repo.reservationById(session.hotelId, id);
  if (!reservation) return NextResponse.json({ error: "Reservation not found." }, { status: 404 });
  const hotel = await repo.hotelById(session.hotelId);
  const targetDate = body.businessDate ? String(body.businessDate) : (hotel ? getHotelBusinessDate(hotel) : undefined);
  let overrideNote = "";
  if (targetDate) {
    const lockCheck = await assertBusinessDateWritable(session.hotelId, targetDate, session, body.overrideReason);
    if (!lockCheck.ok) {
      return NextResponse.json({ error: lockCheck.error }, { status: lockCheck.status });
    }
    if (lockCheck.isBackdatedOverride) {
      overrideNote = ` [Back-dated override on ${targetDate}: ${String(body.overrideReason).trim()}]`;
    }
  }
  const guest = await repo.guestById(reservation.guestId);

  if (body.kind === "charge") {
    const label = String(body.label || "Extra charge");
    await repo.insertCharge({
      id: newId(), hotelId: session.hotelId, reservationId: id, label, amount, businessDate: targetDate, createdById: session.userId,
    });
    await audit(session.hotelId, session, `Charge ${money(amount)} (${label}) added to ${guest?.name}${overrideNote}`);
  } else if (body.kind === "payment") {
    const method = String(body.method || "Cash");
    await repo.insertPayment({
      id: newId(), hotelId: session.hotelId, reservationId: id, method, amount, businessDate: targetDate, createdById: session.userId,
    });
    await audit(session.hotelId, session, `Payment ${money(amount)} (${method}) from ${guest?.name}${overrideNote}`);
  } else if (body.kind === "discount") {
    if (!["OWNER", "MANAGER"].includes(session.role)) {
      return NextResponse.json({ error: "Only Owner or Manager can apply discounts." }, { status: 403 });
    }
    const reason = String(body.label || "Owner discount").trim();
    await repo.insertCharge({
      id: newId(), hotelId: session.hotelId, reservationId: id,
      label: `Discount (${reason})`, amount: -amount, businessDate: targetDate, createdById: session.userId,
    });
    await audit(session.hotelId, session, `Discount ${money(amount)} (${reason}) applied for ${guest?.name}${overrideNote}`);
  } else {
    return NextResponse.json({ error: "Unknown folio action." }, { status: 400 });
  }
  return NextResponse.json({ ok: true });
}
