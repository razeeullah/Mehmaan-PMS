import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { newId, nowISO, repo } from "@/lib/db";
import { audit, createBooking } from "@/lib/data";
import { money, toPaisa } from "@/lib/core";

type IncomingItem = {
  idempotencyKey: string;
  type: "checkin" | "checkout" | "walkin" | "folio_charge" | "folio_payment" | "housekeeping";
  label?: string;
  payload: Record<string, unknown>;
  clientTimestamp?: string;
  deviceId?: string;
};

export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Not authorized." }, { status: 401 });

  const body = await req.json().catch(() => ({}));
  const items: IncomingItem[] = Array.isArray(body.items) ? body.items : [];
  const results: { idempotencyKey: string; status: string; message?: string; conflictId?: string }[] = [];

  for (const item of items) {
    if (!item?.idempotencyKey || !item?.type) continue;

    // 1. Idempotency replay check
    const existing = await repo.syncIdempotencyByKey(session.hotelId, item.idempotencyKey);
    if (existing) {
      const parsed = JSON.parse(existing.resultJson || "{}");
      results.push({ idempotencyKey: item.idempotencyKey, ...parsed, status: "replayed" });
      continue;
    }

    if (session.role === "HOUSEKEEPING" && item.type !== "housekeeping") {
      results.push({ idempotencyKey: item.idempotencyKey, status: "denied", message: "Housekeeping cannot sync front-desk actions." });
      continue;
    }

    const syncTs = nowISO();
    const clientTs = item.clientTimestamp || syncTs;
    const dev = (item.deviceId || "unknown").slice(0, 8);
    const metaTag = `[Offline ${clientTs.slice(0, 16)} → Synced ${syncTs.slice(0, 16)} | Dev ${dev}]`;
    const p = item.payload || {};
    let outcome: { status: string; message?: string; conflictId?: string } = { status: "synced" };

    try {
      if (item.type === "housekeeping") {
        const roomId = String(p.roomId || "");
        const hkStatus = String(p.status || "");
        const room = await repo.roomById(session.hotelId, roomId);
        if (room && ["dirty", "cleaning", "clean", "inspected"].includes(hkStatus)) {
          if (hkStatus === "inspected" && session.role === "HOUSEKEEPING") {
            outcome = { status: "denied", message: "Only supervisor/front desk can mark Inspected." };
          } else {
            await repo.setHousekeeping(roomId, hkStatus);
            await audit(session.hotelId, session, `Room ${room.number} marked ${hkStatus} ${metaTag}`);
            outcome = { status: "synced", message: `Room ${room.number} → ${hkStatus}` };
          }
        }
      } else if (item.type === "checkin") {
        const resId = String(p.reservationId || "");
        const res = await repo.reservationById(session.hotelId, resId);
        if (res && res.status === "confirmed") {
          await repo.setReservationStatus(resId, "checked_in");
          await repo.setReservationCheckTimes(resId, "checkInAt", clientTs);
          await audit(session.hotelId, session, `Checked in [Res ${resId.slice(0, 8)}] ${metaTag}`);
          outcome = { status: "synced", message: "Checked in" };
        }
      } else if (item.type === "checkout") {
        const resId = String(p.reservationId || "");
        const res = await repo.reservationById(session.hotelId, resId);
        if (res && res.status === "checked_in") {
          await repo.setReservationStatus(resId, "checked_out");
          await repo.setReservationCheckTimes(resId, "checkOutAt", clientTs);
          await repo.setHousekeeping(res.roomId, "dirty");
          await audit(session.hotelId, session, `Checked out [Res ${resId.slice(0, 8)}] ${metaTag}`);
          outcome = { status: "synced", message: "Checked out" };
        }
      } else if (item.type === "folio_charge") {
        const resId = String(p.reservationId || "");
        const amountPaisa = toPaisa(Number(p.amount));
        const res = await repo.reservationById(session.hotelId, resId);
        if (res && amountPaisa > 0) {
          const label = String(p.label || "Extra charge");
          await repo.insertCharge({
            id: newId(),
            hotelId: session.hotelId,
            reservationId: resId,
            label,
            amount: amountPaisa,
            createdById: session.userId,
          });
          await audit(session.hotelId, session, `Charge ${money(amountPaisa)} (${label}) [Res ${resId.slice(0, 8)}] ${metaTag}`);
          outcome = { status: "synced", message: `Charge ${money(amountPaisa)}` };
        }
      } else if (item.type === "folio_payment") {
        const resId = String(p.reservationId || "");
        const amountPaisa = toPaisa(Number(p.amount));
        const res = await repo.reservationById(session.hotelId, resId);
        if (res && amountPaisa > 0) {
          const method = String(p.method || "Cash");
          await repo.insertPayment({
            id: newId(),
            hotelId: session.hotelId,
            reservationId: resId,
            method,
            amount: amountPaisa,
            reference: `Offline sync ${clientTs.slice(0, 16)}`,
            createdById: session.userId,
          });
          await audit(session.hotelId, session, `Payment ${money(amountPaisa)} (${method}) [Res ${resId.slice(0, 8)}] ${metaTag}`);
          outcome = { status: "synced", message: `Payment ${money(amountPaisa)}` };
        }
      } else if (item.type === "walkin") {
        try {
          const { room, reservation } = await createBooking(
            session.hotelId,
            {
              guestName: String(p.guestName || ""),
              phone: String(p.phone || ""),
              checkIn: String(p.checkIn || ""),
              checkOut: String(p.checkOut || ""),
              roomTypeId: String(p.roomTypeId || ""),
              roomId: p.roomId ? String(p.roomId) : undefined,
              guests: Number(p.guests || 2),
              source: String(p.source || "Walk-in (Offline)"),
              idType: p.idType ? String(p.idType) : undefined,
              idNumber: p.idNumber ? String(p.idNumber) : undefined,
              idConsent: Boolean(p.idConsent),
              nationality: p.nationality ? String(p.nationality) : undefined,
              city: p.city ? String(p.city) : undefined,
              vehicleNumber: p.vehicleNumber ? String(p.vehicleNumber) : undefined,
              advanceAmountRs: Number(p.advanceAmountRs || 0),
              advanceMethod: p.advanceMethod ? String(p.advanceMethod) : undefined,
              autoCheckIn: Boolean(p.autoCheckIn),
            },
            `${session.name} ${metaTag}`
          );
          outcome = { status: "synced", message: `Walk-in Room ${room.number} (${reservation.id.slice(0, 8)})` };
        } catch (err) {
          // Conflict (e.g. room sold online while offline) -> surface in Conflict Inbox, never drop or overwrite!
          const reason = err instanceof Error ? err.message : "Availability conflict during sync.";
          const conflictId = newId();
          await repo.insertSyncConflict({
            id: conflictId,
            hotelId: session.hotelId,
            idempotencyKey: item.idempotencyKey,
            actionType: "walkin",
            summary: `${p.guestName || "Guest"} (${p.phone || ""}) · ${p.checkIn} → ${p.checkOut}`,
            payloadJson: JSON.stringify(p),
            conflictReason: reason,
            existingReservationId: null,
            status: "open",
            createdAt: syncTs,
          });
          await audit(session.hotelId, session, `Offline sync CONFLICT: ${p.guestName} (${reason}) ${metaTag}`);
          outcome = { status: "conflict", conflictId, message: reason };
        }
      }
    } catch (err) {
      outcome = { status: "error", message: err instanceof Error ? err.message : "Sync error" };
    }

    await repo.insertSyncIdempotency({
      idempotencyKey: item.idempotencyKey,
      hotelId: session.hotelId,
      actionType: item.type,
      resultJson: JSON.stringify(outcome),
      createdAt: syncTs,
    });
    results.push({ idempotencyKey: item.idempotencyKey, ...outcome });
  }

  return NextResponse.json({ ok: true, results });
}
