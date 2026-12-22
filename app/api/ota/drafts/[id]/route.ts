import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { newId, nowISO, repo } from "@/lib/db";
import { audit } from "@/lib/data";
import { isRoomAvailable, nightsBetween } from "@/lib/core";
import { checkRangeOverbooking } from "@/lib/ota-alerts";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session || session.role === "HOUSEKEEPING") {
    return NextResponse.json({ error: "Not authorized." }, { status: 403 });
  }
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const draft = await repo.otaDraftById(session.hotelId, id);
  if (!draft) return NextResponse.json({ error: "Draft not found." }, { status: 404 });

  if (body.action === "reject" || body.action === "resolve") {
    const nextStatus = body.action === "reject" ? "rejected" : "resolved";
    await repo.updateOtaDraftStatus(session.hotelId, id, nextStatus);
    await audit(session.hotelId, session, `OTA draft ${nextStatus} (${draft.source} ${draft.otaBookingId || ""})`);
    return NextResponse.json({ ok: true, message: `Draft marked ${nextStatus}.` });
  }

  if (body.action === "confirm") {
    const roomTypeId = String(body.roomTypeId || draft.roomTypeId || "");
    const guestName = String(body.guestName || draft.guestName || "").trim();
    const phone = String(body.phone || draft.phone || "").trim();
    const checkIn = String(body.checkIn || draft.checkIn || "").trim();
    const checkOut = String(body.checkOut || draft.checkOut || "").trim();
    const overrideReason = String(body.overrideReason || "").trim();

    if (!roomTypeId) {
      return NextResponse.json({ error: "Map the OTA room type to a Mehmaan room type before confirming." }, { status: 400 });
    }
    if (!guestName || !phone || !checkIn || !checkOut || checkOut <= checkIn) {
      return NextResponse.json({ error: "Guest name, phone, and valid check-in/out dates are required." }, { status: 400 });
    }

    const [roomType, rawRooms, allRes, icalBlocks] = await Promise.all([
      repo.roomTypeById(session.hotelId, roomTypeId),
      repo.rooms(session.hotelId),
      repo.reservations(session.hotelId),
      repo.icalBlocks(session.hotelId),
    ]);
    if (!roomType) return NextResponse.json({ error: "Room type not found." }, { status: 404 });

    const rooms = rawRooms.map((r) => ({ ...r, maintenance: r.maintenance === 1 }));
    const ob = checkRangeOverbooking(rooms, roomType, allRes, icalBlocks, checkIn, checkOut);

    if (ob.overbooked) {
      if (!["OWNER", "MANAGER"].includes(session.role)) {
        return NextResponse.json(
          { error: `Overbooking blocked (${ob.conflicts[0]}). Owner or Manager override required.` },
          { status: 403 }
        );
      }
      if (!overrideReason) {
        return NextResponse.json(
          { error: `Overbooking detected (${ob.conflicts[0]}). Enter an override reason to confirm.` },
          { status: 400 }
        );
      }
    }

    const activePool = allRes
      .filter((r) => ["confirmed", "checked_in"].includes(r.status))
      .map((r) => ({ ...r, charges: [], payments: [] }));
    const sellableTypeRooms = rooms.filter((r) => r.roomTypeId === roomType.id && !r.maintenance);
    const chosenRoom =
      sellableTypeRooms.find((r) => isRoomAvailable(activePool, r.id, checkIn, checkOut)) ||
      (ob.overbooked ? sellableTypeRooms[0] : undefined);

    if (!chosenRoom) {
      return NextResponse.json({ error: "No sellable rooms exist for this room type." }, { status: 400 });
    }

    const guestId = newId();
    await repo.insertGuest({
      id: guestId,
      hotelId: session.hotelId,
      name: guestName,
      phone,
      email: null,
      nationality: "Pakistani",
    });

    const nights = Math.max(1, nightsBetween(checkIn, checkOut));
    const totalPaisa = draft.totalPaisa > 0 ? draft.totalPaisa : roomType.baseRate * nights;
    const ratePerNight = Math.round(totalPaisa / nights);
    const resId = newId();

    await repo.insertReservation({
      id: resId,
      hotelId: session.hotelId,
      roomId: chosenRoom.id,
      guestId,
      checkIn,
      checkOut,
      guests: draft.guests || 2,
      status: "confirmed",
      source: draft.source,
      ratePerNight,
      notes: ob.overbooked ? `Overbooking override: ${overrideReason}` : null,
      otaBookingId: draft.otaBookingId,
      commissionPaisa: draft.commissionPaisa,
      createdAt: nowISO(),
    });

    await repo.insertCharge({
      id: newId(),
      hotelId: session.hotelId,
      reservationId: resId,
      label: `Room ${nights} night(s) (${draft.source})`,
      amount: totalPaisa,
      createdById: session.userId,
    });

    await repo.updateOtaDraftStatus(session.hotelId, id, "confirmed", resId);
    await audit(
      session.hotelId,
      session,
      `OTA draft confirmed: ${guestName}, Room ${chosenRoom.number} (${draft.source} ${draft.otaBookingId || ""})${ob.overbooked ? ` [OVERBOOKING OVERRIDE: ${overrideReason}]` : ""}`
    );

    return NextResponse.json({ ok: true, reservationId: resId, message: `Confirmed into Room ${chosenRoom.number}.` });
  }

  return NextResponse.json({ error: "Invalid action." }, { status: 400 });
}
