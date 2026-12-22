import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { audit, getHotelState } from "@/lib/data";
import { newId, repo } from "@/lib/db";
import { addDays, isRoomAvailable, money, toPaisa } from "@/lib/core";
import { encryptIdNumber } from "@/lib/crypto";
import {
  getHotelBusinessDate,
  parseNightAuditConfig,
  roomPostingIdempotencyKey,
} from "@/lib/night-audit";

export async function POST(req: Request) {
  const session = await getSession();
  if (!session || session.role === "HOUSEKEEPING") {
    return NextResponse.json({ error: "Not authorized." }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const action = String(body.action || "");
  const hotel = await repo.hotelById(session.hotelId);
  if (!hotel) return NextResponse.json({ error: "Hotel not found." }, { status: 404 });

  const cfg = parseNightAuditConfig(hotel.nightAuditConfigJson);
  if (session.role === "FRONT_DESK" && !cfg.allowFrontDeskAudit) {
    return NextResponse.json({ error: "Front Desk is not permitted to perform Night Audit actions." }, { status: 403 });
  }

  const businessDate = getHotelBusinessDate(hotel);

  if (action === "save_config") {
    if (!["OWNER", "MANAGER"].includes(session.role)) {
      return NextResponse.json({ error: "Only Owner or Manager can update Night Audit settings." }, { status: 403 });
    }
    const nextCfg = {
      noShowFeeMode: ["none", "fixed", "first_night"].includes(body.noShowFeeMode) ? body.noShowFeeMode : cfg.noShowFeeMode,
      noShowFeePaisa: Math.max(0, toPaisa(Number(body.noShowFeeRs ?? cfg.noShowFeePaisa / 100))),
      cashVarianceThresholdPaisa: Math.max(0, toPaisa(Number(body.cashVarianceThresholdRs ?? cfg.cashVarianceThresholdPaisa / 100))),
      roomTaxPct: Math.max(0, Math.min(100, Number(body.roomTaxPct ?? cfg.roomTaxPct))),
      serviceChargePct: Math.max(0, Math.min(100, Number(body.serviceChargePct ?? cfg.serviceChargePct))),
      allowFrontDeskAudit: body.allowFrontDeskAudit !== undefined ? Boolean(body.allowFrontDeskAudit) : cfg.allowFrontDeskAudit,
    };
    await repo.setNightAuditConfig(session.hotelId, JSON.stringify(nextCfg));
    await audit(session.hotelId, session, `Night Audit config updated (No-show: ${nextCfg.noShowFeeMode}, Variance limit: ${money(nextCfg.cashVarianceThresholdPaisa)})`);
    return NextResponse.json({ ok: true, config: nextCfg });
  }

  if (action === "mark_noshow") {
    const resId = String(body.reservationId || "");
    const res = await repo.reservationById(session.hotelId, resId);
    if (!res) return NextResponse.json({ error: "Reservation not found." }, { status: 404 });
    const guest = await repo.guestById(res.guestId);
    const fee =
      cfg.noShowFeeMode === "first_night"
        ? res.ratePerNight
        : cfg.noShowFeeMode === "fixed"
        ? cfg.noShowFeePaisa
        : 0;
    await repo.setReservationStatus(resId, "cancelled");
    if (fee > 0) {
      await repo.insertCharge({
        id: newId(),
        hotelId: session.hotelId,
        reservationId: resId,
        label: `No-show fee (${businessDate})`,
        amount: fee,
        businessDate,
        idempotencyKey: `na-noshow:${businessDate}:${resId}`,
        createdById: session.userId,
      });
    }
    await audit(session.hotelId, session, `Night Audit: ${guest?.name} marked no-show (fee ${money(fee)})`);
    return NextResponse.json({ ok: true });
  }

  if (action === "checkin") {
    const resId = String(body.reservationId || "");
    const res = await repo.reservationById(session.hotelId, resId);
    if (!res) return NextResponse.json({ error: "Reservation not found." }, { status: 404 });
    await repo.setReservationStatus(resId, "checked_in");
    await repo.setReservationCheckTimes(resId, "checkInAt", new Date().toISOString());
    await audit(session.hotelId, session, `Night Audit: checked in reservation ${resId.slice(0, 8)}`);
    return NextResponse.json({ ok: true });
  }

  if (action === "checkout") {
    const resId = String(body.reservationId || "");
    const res = await repo.reservationById(session.hotelId, resId);
    if (!res) return NextResponse.json({ error: "Reservation not found." }, { status: 404 });
    await repo.setReservationStatus(resId, "checked_out");
    await repo.setReservationCheckTimes(resId, "checkOutAt", new Date().toISOString());
    await repo.setHousekeeping(res.roomId, "dirty");
    await audit(session.hotelId, session, `Night Audit: checked out overdue reservation ${resId.slice(0, 8)}`);
    return NextResponse.json({ ok: true });
  }

  if (action === "extend_one_night") {
    const resId = String(body.reservationId || "");
    const state = await getHotelState(session.hotelId);
    const res = state.reservations.find((r) => r.id === resId);
    if (!res) return NextResponse.json({ error: "Reservation not found." }, { status: 404 });
    const nextCheckOut = addDays(res.checkOut, 1);
    const others = state.reservations.filter((r) => r.id !== resId);
    if (!isRoomAvailable(others, res.roomId, res.checkOut, nextCheckOut)) {
      return NextResponse.json({ error: "Room is already booked for tomorrow night; shift room or check out." }, { status: 409 });
    }
    await repo.updateReservationStay(resId, nextCheckOut);
    await audit(session.hotelId, session, `Night Audit: extended ${res.guest.name} stay to ${nextCheckOut}`);
    return NextResponse.json({ ok: true });
  }

  if (action === "complete_id") {
    const resId = String(body.reservationId || "");
    const res = await repo.reservationById(session.hotelId, resId);
    if (!res) return NextResponse.json({ error: "Reservation not found." }, { status: 404 });
    const guest = await repo.guestById(res.guestId);
    if (!guest) return NextResponse.json({ error: "Guest not found." }, { status: 404 });
    const idNumber = String(body.idNumber || "").trim();
    if (!idNumber) return NextResponse.json({ error: "Enter CNIC or passport number." }, { status: 400 });
    await repo.updateGuestDetails(res.guestId, guest.email, String(body.idType || "CNIC"), encryptIdNumber(idNumber));
    await audit(session.hotelId, session, `Night Audit: completed ID for ${guest.name}`);
    return NextResponse.json({ ok: true });
  }

  if (action === "mark_clean") {
    const roomId = String(body.roomId || "");
    const room = await repo.roomById(session.hotelId, roomId);
    if (!room) return NextResponse.json({ error: "Room not found." }, { status: 404 });
    await repo.setHousekeeping(roomId, "clean");
    await audit(session.hotelId, session, `Night Audit: Room ${room.number} marked clean`);
    return NextResponse.json({ ok: true });
  }

  if (action === "post_room_charge") {
    const resId = String(body.reservationId || "");
    const res = await repo.reservationById(session.hotelId, resId);
    if (!res) return NextResponse.json({ error: "Reservation not found." }, { status: 404 });
    const key = roomPostingIdempotencyKey(businessDate, resId);
    const existing = await repo.chargeByIdempotency(session.hotelId, key);
    if (!existing) {
      await repo.insertCharge({
        id: newId(),
        hotelId: session.hotelId,
        reservationId: resId,
        label: `Room charge (${businessDate})`,
        amount: res.ratePerNight,
        businessDate,
        idempotencyKey: key,
        createdById: session.userId,
      });
      await audit(session.hotelId, session, `Night Audit: posted room charge ${money(res.ratePerNight)} for ${businessDate}`);
    }
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unknown Night Audit action." }, { status: 400 });
}
