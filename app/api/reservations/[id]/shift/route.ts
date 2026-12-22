import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { newId, repo } from "@/lib/db";
import { audit } from "@/lib/data";
import { isRoomAvailable, money, nightsBetween, todayISO, toPaisa } from "@/lib/core";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session || session.role === "HOUSEKEEPING") {
    return NextResponse.json({ error: "Not authorized." }, { status: 403 });
  }
  const { id } = await params;
  const reservation = await repo.reservationById(session.hotelId, id);
  if (!reservation) return NextResponse.json({ error: "Reservation not found." }, { status: 404 });

  const t = todayISO();
  const from = reservation.checkIn > t ? reservation.checkIn : t;
  const remainingNights = Math.max(1, nightsBetween(from, reservation.checkOut));

  const [rooms, roomTypes, allRes] = await Promise.all([
    repo.rooms(session.hotelId),
    repo.roomTypes(session.hotelId),
    repo.reservations(session.hotelId),
  ]);
  const typeById = new Map(roomTypes.map((rt) => [rt.id, rt]));
  const active = allRes
    .filter((r) => ["confirmed", "checked_in"].includes(r.status) && r.id !== id)
    .map((r) => ({ ...r, charges: [], payments: [] }));

  const candidates = rooms
    .filter((r) => r.id !== reservation.roomId && r.maintenance === 0 && isRoomAvailable(active, r.id, from, reservation.checkOut))
    .map((r) => {
      const rt = typeById.get(r.roomTypeId)!;
      const diffPerNight = rt.baseRate - reservation.ratePerNight;
      return {
        id: r.id,
        number: r.number,
        housekeeping: r.housekeeping,
        roomTypeName: rt.name,
        baseRate: rt.baseRate,
        diffTotal: diffPerNight * remainingNights,
        remainingNights,
      };
    });

  return NextResponse.json({ candidates, remainingNights });
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session || session.role === "HOUSEKEEPING") {
    return NextResponse.json({ error: "Not authorized." }, { status: 403 });
  }
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const targetRoomId = String(body.targetRoomId || "");
  const rateMode: "keep" | "new" | "custom" =
    body.rateMode === "keep" || body.rateMode === "custom"
      ? body.rateMode
      : body.adjustRate === false
      ? "keep"
      : "new";
  const reason = String(body.reason || "").trim();

  const reservation = await repo.reservationById(session.hotelId, id);
  if (!reservation || !["confirmed", "checked_in"].includes(reservation.status)) {
    return NextResponse.json({ error: "Only active reservations can be shifted." }, { status: 400 });
  }

  const [oldRoom, newRoom, guest, allRes] = await Promise.all([
    repo.roomById(session.hotelId, reservation.roomId),
    repo.roomById(session.hotelId, targetRoomId),
    repo.guestById(reservation.guestId),
    repo.reservations(session.hotelId),
  ]);
  if (!newRoom || newRoom.maintenance === 1) {
    return NextResponse.json({ error: "Target room is unavailable." }, { status: 400 });
  }
  const newType = await repo.roomTypeById(session.hotelId, newRoom.roomTypeId);
  if (!newType) return NextResponse.json({ error: "Room type not found." }, { status: 404 });

  const t = todayISO();
  const from = reservation.checkIn > t ? reservation.checkIn : t;
  const active = allRes
    .filter((r) => ["confirmed", "checked_in"].includes(r.status) && r.id !== id)
    .map((r) => ({ ...r, charges: [], payments: [] }));

  if (!isRoomAvailable(active, newRoom.id, from, reservation.checkOut)) {
    return NextResponse.json({ error: `Room ${newRoom.number} is already occupied for those dates.` }, { status: 409 });
  }

  const remainingNights = Math.max(1, nightsBetween(from, reservation.checkOut));
  let adjustmentPaisa = 0;
  let newRatePerNight = reservation.ratePerNight;

  if (rateMode === "new") {
    newRatePerNight = newType.baseRate;
    adjustmentPaisa = (newType.baseRate - reservation.ratePerNight) * remainingNights;
  } else if (rateMode === "custom") {
    if (!reason) {
      return NextResponse.json({ error: "Reason is required for a custom rate adjustment." }, { status: 400 });
    }
    adjustmentPaisa = toPaisa(Number(body.customAdjustmentRs || 0));
  }

  await repo.shiftReservationRoom(id, newRoom.id, newRatePerNight);
  if (reservation.status === "checked_in" && oldRoom) {
    await repo.setHousekeeping(oldRoom.id, "dirty");
  }
  if (adjustmentPaisa !== 0) {
    await repo.insertCharge({
      id: newId(),
      hotelId: session.hotelId,
      reservationId: id,
      label: `Room shift ${oldRoom?.number || "?"} → ${newRoom.number}${reason ? ` (${reason})` : ` (${remainingNights} nt)`}`,
      amount: adjustmentPaisa,
      createdById: session.userId,
    });
  }

  await audit(
    session.hotelId,
    session,
    `Room shifted: ${guest?.name} Room ${oldRoom?.number} → Room ${newRoom.number} [${rateMode}]${adjustmentPaisa !== 0 ? ` (${adjustmentPaisa > 0 ? "+" : "-"}${money(Math.abs(adjustmentPaisa))})` : ""}${reason ? ` — ${reason}` : ""}`
  );

  return NextResponse.json({ ok: true, message: `Shifted to Room ${newRoom.number}.` });
}
