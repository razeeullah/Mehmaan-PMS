import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { newId, nowISO, repo } from "@/lib/db";
import { audit } from "@/lib/data";
import { nightsBetween, toPaisa } from "@/lib/core";
import { encryptIdNumber } from "@/lib/crypto";
import { previewImport, type DuplicateMode, type ImportKind } from "@/lib/importer";

export async function POST(req: Request) {
  const session = await getSession();
  if (!session || !["OWNER", "MANAGER"].includes(session.role)) {
    return NextResponse.json({ error: "Only Owner or Manager can import data." }, { status: 403 });
  }
  const body = await req.json().catch(() => ({}));
  const kind = body.kind as ImportKind;
  const fileName = String(body.fileName || `${kind}.csv`).slice(0, 120);
  const rows = Array.isArray(body.rows) ? body.rows : [];
  const duplicateMode: DuplicateMode =
    body.duplicateMode === "merge" || body.duplicateMode === "create_new" ? body.duplicateMode : "skip";

  if (!["rooms", "rates", "guests", "reservations"].includes(kind)) {
    return NextResponse.json({ error: "Invalid import type." }, { status: 400 });
  }

  try {
    const { results, summary } = await previewImport(session.hotelId, kind, rows, duplicateMode);
    const createdIds = {
      roomTypeIds: [] as string[],
      roomIds: [] as string[],
      guestIds: [] as string[],
      reservationIds: [] as string[],
      chargeIds: [] as string[],
      paymentIds: [] as string[],
    };

    let importedCount = 0;

    if (kind === "rooms") {
      const types = await repo.roomTypes(session.hotelId);
      const typeMap = new Map(types.map((t) => [t.name.toLowerCase(), t]));
      for (const r of results) {
        if (r.status !== "valid") continue;
        const rtName = r.data.roomType.trim();
        let rt = typeMap.get(rtName.toLowerCase());
        if (!rt) {
          rt = {
            id: newId(),
            hotelId: session.hotelId,
            name: rtName,
            baseRate: toPaisa(Number(r.data.baseRatePkr)),
            capacity: Number(r.data.capacity || 2),
          };
          await repo.insertRoomType(rt);
          typeMap.set(rtName.toLowerCase(), rt);
          createdIds.roomTypeIds.push(rt.id);
        }
        const roomId = newId();
        await repo.insertRoom({
          id: roomId,
          hotelId: session.hotelId,
          roomTypeId: rt.id,
          number: r.data.roomNumber.trim(),
          floor: r.data.floor?.trim() || r.data.roomNumber.trim()[0] || "1",
          housekeeping: r.data.housekeeping || "clean",
          maintenance: 0,
        });
        createdIds.roomIds.push(roomId);
        importedCount++;
      }
    } else if (kind === "rates") {
      for (const r of results) {
        if (r.status !== "valid") continue;
        const ratePaisa = toPaisa(Number(r.data.baseRatePkr));
        if (r.existingId) {
          await repo.setRoomTypeRate(session.hotelId, r.existingId, ratePaisa);
        } else {
          const rtId = newId();
          await repo.insertRoomType({
            id: rtId,
            hotelId: session.hotelId,
            name: r.data.roomType.trim(),
            baseRate: ratePaisa,
            capacity: Number(r.data.capacity || 2),
          });
          createdIds.roomTypeIds.push(rtId);
        }
        importedCount++;
      }
    } else if (kind === "guests") {
      for (const r of results) {
        if (r.status === "valid") {
          const gId = newId();
          await repo.insertGuest({
            id: gId,
            hotelId: session.hotelId,
            name: r.data.name.trim(),
            phone: r.data.phone.trim(),
            email: null,
            idType: r.data.idType?.trim() || (r.data.idNumber ? "CNIC" : null),
            idNumber: r.data.idNumber ? encryptIdNumber(r.data.idNumber) : null,
            nationality: r.data.nationality?.trim() || "Pakistani",
            city: r.data.city?.trim() || null,
          });
          createdIds.guestIds.push(gId);
          importedCount++;
        } else if (r.status === "duplicate" && r.existingId && duplicateMode === "merge") {
          const existing = await repo.guestById(r.existingId);
          if (existing && existing.hotelId === session.hotelId) {
            await repo.updateGuestDetails(
              existing.id,
              existing.email,
              existing.idType || r.data.idType || "CNIC",
              existing.idNumber || (r.data.idNumber ? encryptIdNumber(r.data.idNumber) : null)
            );
            importedCount++;
          }
        }
      }
    } else if (kind === "reservations") {
      const existingGuests = await repo.guests(session.hotelId);
      const guestByPhone = new Map(existingGuests.map((g) => [g.phone.replace(/\D/g, "").slice(-10), g.id]));
      for (const r of results) {
        if (r.status !== "valid") continue;
        const phoneKey = r.data.phone.replace(/\D/g, "").slice(-10);
        let guestId = guestByPhone.get(phoneKey);
        if (!guestId) {
          guestId = newId();
          await repo.insertGuest({
            id: guestId,
            hotelId: session.hotelId,
            name: r.data.guestName.trim(),
            phone: r.data.phone.trim(),
            email: null,
            nationality: "Pakistani",
          });
          guestByPhone.set(phoneKey, guestId);
          createdIds.guestIds.push(guestId);
        }
        const resId = newId();
        const nights = Math.max(1, nightsBetween(r.data.checkIn, r.data.checkOut));
        const ratePaisa = toPaisa(Number(r.data.ratePkr));
        await repo.insertReservation({
          id: resId,
          hotelId: session.hotelId,
          roomId: r.data.roomId,
          guestId,
          checkIn: r.data.checkIn,
          checkOut: r.data.checkOut,
          guests: 2,
          status: "confirmed",
          source: r.data.source?.trim() || "Imported",
          ratePerNight: ratePaisa,
          createdAt: nowISO(),
        });
        createdIds.reservationIds.push(resId);

        const chargeId = newId();
        await repo.insertCharge({
          id: chargeId,
          hotelId: session.hotelId,
          reservationId: resId,
          label: `Room ${nights} night(s)`,
          amount: ratePaisa * nights,
          createdById: session.userId,
        });
        createdIds.chargeIds.push(chargeId);

        const adv = Number(r.data.advancePaidPkr || 0);
        if (adv > 0) {
          const payId = newId();
          await repo.insertPayment({
            id: payId,
            hotelId: session.hotelId,
            reservationId: resId,
            method: "Advance (Imported)",
            amount: toPaisa(adv),
            createdById: session.userId,
          });
          createdIds.paymentIds.push(payId);
        }
        importedCount++;
      }
    }

    const batchId = newId();
    await repo.insertImportBatch({
      id: batchId,
      hotelId: session.hotelId,
      actorName: session.name,
      kind,
      fileName,
      importedCount,
      skippedCount: summary.skip,
      failedCount: summary.error,
      createdIdsJson: JSON.stringify(createdIds),
      status: "completed",
      createdAt: nowISO(),
    });

    await audit(
      session.hotelId,
      session,
      `Import completed (${kind}, ${fileName}): ${importedCount} imported, ${summary.skip} skipped, ${summary.error} failed`
    );

    return NextResponse.json({
      ok: true,
      batchId,
      importedCount,
      skippedCount: summary.skip,
      failedCount: summary.error,
      message: `Imported ${importedCount} row(s). Skipped ${summary.skip}, Failed ${summary.error}.`,
    });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Import failed." }, { status: 400 });
  }
}
