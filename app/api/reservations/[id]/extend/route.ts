import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { newId, repo } from "@/lib/db";
import { audit } from "@/lib/data";
import { isRoomAvailable, money, nightsBetween } from "@/lib/core";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session || session.role === "HOUSEKEEPING") {
    return NextResponse.json({ error: "Not authorized." }, { status: 403 });
  }
  const { id } = await params;
  const newCheckOut = new URL(req.url).searchParams.get("newCheckOut") || "";
  const reservation = await repo.reservationById(session.hotelId, id);
  if (!reservation) return NextResponse.json({ error: "Reservation not found." }, { status: 404 });
  if (!newCheckOut || newCheckOut <= reservation.checkIn) {
    return NextResponse.json({ error: "New check-out must be after check-in." }, { status: 400 });
  }

  const deltaNights = nightsBetween(reservation.checkOut, newCheckOut);
  const deltaAmountPaisa = deltaNights * reservation.ratePerNight;

  const [rooms, roomTypes, allRes] = await Promise.all([
    repo.rooms(session.hotelId),
    repo.roomTypes(session.hotelId),
    repo.reservations(session.hotelId),
  ]);
  const typeById = new Map(roomTypes.map((rt) => [rt.id, rt]));
  const active = allRes
    .filter((r) => ["confirmed", "checked_in"].includes(r.status) && r.id !== id)
    .map((r) => ({ ...r, charges: [], payments: [] }));

  const sameRoomAvailable =
    deltaNights <= 0 || isRoomAvailable(active, reservation.roomId, reservation.checkOut, newCheckOut);

  const alternatives = sameRoomAvailable
    ? []
    : rooms
        .filter((r) => r.id !== reservation.roomId && r.maintenance === 0 && isRoomAvailable(active, r.id, reservation.checkIn, newCheckOut))
        .map((r) => {
          const rt = typeById.get(r.roomTypeId)!;
          return {
            id: r.id,
            number: r.number,
            housekeeping: r.housekeeping,
            roomTypeName: rt.name,
            baseRate: rt.baseRate,
          };
        });

  return NextResponse.json({
    sameRoomAvailable,
    deltaNights,
    deltaAmountPaisa,
    alternatives,
  });
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session || session.role === "HOUSEKEEPING") {
    return NextResponse.json({ error: "Not authorized." }, { status: 403 });
  }
  const { id } = await params;
  const { newCheckOut, targetRoomId } = await req.json().catch(() => ({}));

  const reservation = await repo.reservationById(session.hotelId, id);
  if (!reservation || !["confirmed", "checked_in"].includes(reservation.status)) {
    return NextResponse.json({ error: "Only active stays can be extended or shortened." }, { status: 400 });
  }
  if (!newCheckOut || newCheckOut <= reservation.checkIn) {
    return NextResponse.json({ error: "New check-out date must be after check-in." }, { status: 400 });
  }
  if (newCheckOut === reservation.checkOut) {
    return NextResponse.json({ error: "Check-out date is unchanged." }, { status: 400 });
  }

  const [oldRoom, guest, allRes] = await Promise.all([
    repo.roomById(session.hotelId, reservation.roomId),
    repo.guestById(reservation.guestId),
    repo.reservations(session.hotelId),
  ]);
  const active = allRes
    .filter((r) => ["confirmed", "checked_in"].includes(r.status) && r.id !== id)
    .map((r) => ({ ...r, charges: [], payments: [] }));

  const deltaNights = nightsBetween(reservation.checkOut, newCheckOut);
  let roomToUseId = reservation.roomId;
  let newRate = reservation.ratePerNight;
  let shiftedLabel = "";

  if (targetRoomId && targetRoomId !== reservation.roomId) {
    const alt = await repo.roomById(session.hotelId, targetRoomId);
    if (!alt || alt.maintenance === 1) {
      return NextResponse.json({ error: "Selected alternative room is unavailable." }, { status: 400 });
    }
    if (!isRoomAvailable(active, alt.id, reservation.checkIn, newCheckOut)) {
      return NextResponse.json({ error: `Room ${alt.number} is not available for the full stay.` }, { status: 409 });
    }
    const altType = await repo.roomTypeById(session.hotelId, alt.roomTypeId);
    roomToUseId = alt.id;
    if (altType) newRate = altType.baseRate;
    if (reservation.status === "checked_in" && oldRoom) {
      await repo.setHousekeeping(oldRoom.id, "dirty");
    }
    shiftedLabel = ` + shifted Room ${oldRoom?.number} → ${alt.number}`;
  } else if (deltaNights > 0 && !isRoomAvailable(active, reservation.roomId, reservation.checkOut, newCheckOut)) {
    return NextResponse.json(
      { error: `Room ${oldRoom?.number} is already booked for the extended dates. Pick an alternative room.` },
      { status: 409 }
    );
  }

  const deltaAmount = deltaNights * newRate;
  await repo.updateReservationStay(id, newCheckOut, roomToUseId, newRate);
  if (deltaAmount !== 0) {
    await repo.insertCharge({
      id: newId(),
      hotelId: session.hotelId,
      reservationId: id,
      label: deltaNights > 0
        ? `Stay extended (+${deltaNights} night${deltaNights === 1 ? "" : "s"})`
        : `Early departure (${deltaNights} night${deltaNights === -1 ? "" : "s"})`,
      amount: deltaAmount,
      createdById: session.userId,
    });
  }

  await audit(
    session.hotelId,
    session,
    `Stay updated: ${guest?.name} ${reservation.checkOut} → ${newCheckOut} (${deltaNights > 0 ? "+" : ""}${deltaNights} nt, ${deltaAmount >= 0 ? "+" : "-"}${money(Math.abs(deltaAmount))})${shiftedLabel}`
  );

  return NextResponse.json({ ok: true, message: `Check-out updated to ${newCheckOut}.` });
}
