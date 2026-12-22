import { repo } from "./db";
import { isRoomAvailable, nightsBetween, toPaisa, validateGuestIdFormat, type ReservationLike } from "./core";
import { decryptIdNumber } from "./crypto";
import { validateAndNormalizePkPhone } from "./whatsapp-templates";

export type ImportKind = "rooms" | "rates" | "guests" | "reservations";
export type DuplicateMode = "skip" | "merge" | "create_new";

export const MAX_IMPORT_ROWS = 5000;

export const IMPORT_FIELDS: Record<ImportKind, { key: string; label: string; required: boolean }[]> = {
  rooms: [
    { key: "roomNumber", label: "Room Number", required: true },
    { key: "roomType", label: "Room Type", required: true },
    { key: "baseRatePkr", label: "Base Rate (PKR)", required: true },
    { key: "capacity", label: "Capacity", required: false },
    { key: "floor", label: "Floor", required: false },
    { key: "housekeeping", label: "Housekeeping", required: false },
  ],
  rates: [
    { key: "roomType", label: "Room Type", required: true },
    { key: "baseRatePkr", label: "Base Rate (PKR)", required: true },
    { key: "capacity", label: "Capacity", required: false },
  ],
  guests: [
    { key: "name", label: "Guest Name", required: true },
    { key: "phone", label: "Phone / WhatsApp", required: true },
    { key: "idType", label: "ID Type (CNIC/Passport)", required: false },
    { key: "idNumber", label: "CNIC / Passport Number", required: false },
    { key: "nationality", label: "Nationality", required: false },
    { key: "city", label: "City / Address", required: false },
  ],
  reservations: [
    { key: "guestName", label: "Guest Name", required: true },
    { key: "phone", label: "Phone / WhatsApp", required: true },
    { key: "roomNumber", label: "Room Number", required: false },
    { key: "roomType", label: "Room Type", required: false },
    { key: "checkIn", label: "Check-In (YYYY-MM-DD)", required: true },
    { key: "checkOut", label: "Check-Out (YYYY-MM-DD)", required: true },
    { key: "ratePkr", label: "Rate / Night (PKR)", required: false },
    { key: "advancePaidPkr", label: "Advance Paid (PKR)", required: false },
    { key: "source", label: "Source", required: false },
  ],
};

export type PreviewRowResult = {
  rowIndex: number;
  status: "valid" | "skip" | "duplicate" | "error";
  warnings: string[];
  errors: string[];
  reason?: string;
  data: Record<string, string>;
  existingId?: string;
};

function isIsoDate(s: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + "T00:00:00Z"));
}

export async function previewImport(
  hotelId: string,
  kind: ImportKind,
  mappedRows: Record<string, string>[],
  duplicateMode: DuplicateMode = "skip"
): Promise<{
  results: PreviewRowResult[];
  summary: { total: number; valid: number; duplicate: number; skip: number; error: number };
}> {
  if (mappedRows.length > MAX_IMPORT_ROWS) {
    throw new Error(`Maximum ${MAX_IMPORT_ROWS} rows per import batch.`);
  }

  const [roomTypes, rooms, guests, reservations] = await Promise.all([
    repo.roomTypes(hotelId),
    repo.rooms(hotelId),
    repo.guests(hotelId),
    repo.reservations(hotelId),
  ]);

  const results: PreviewRowResult[] = [];

  if (kind === "rooms") {
    const existingNums = new Set(rooms.map((r) => r.number.toLowerCase()));
    const seenNums = new Set<string>();
    mappedRows.forEach((d, i) => {
      const errors: string[] = [];
      const warnings: string[] = [];
      const num = (d.roomNumber || "").trim();
      const rt = (d.roomType || "").trim();
      const rate = Number(d.baseRatePkr);
      const cap = Number(d.capacity || 2);
      const hk = (d.housekeeping || "clean").toLowerCase();

      if (!num) errors.push("Missing room number.");
      if (!rt) errors.push("Missing room type.");
      if (!rate || rate <= 0) errors.push("Base rate (PKR) must be > 0.");
      if (d.housekeeping && !["clean", "dirty", "inspected"].includes(hk)) {
        warnings.push(`Unknown housekeeping "${d.housekeeping}", will default to clean.`);
      }

      if (errors.length) {
        results.push({ rowIndex: i + 1, status: "error", warnings, errors, reason: errors.join(" "), data: d });
      } else if (existingNums.has(num.toLowerCase()) || seenNums.has(num.toLowerCase())) {
        results.push({ rowIndex: i + 1, status: "skip", warnings, errors, reason: `Room ${num} already exists.`, data: d });
      } else {
        seenNums.add(num.toLowerCase());
        results.push({ rowIndex: i + 1, status: "valid", warnings, errors, data: { ...d, capacity: String(cap || 2), housekeeping: ["clean", "dirty", "inspected"].includes(hk) ? hk : "clean" } });
      }
    });
  } else if (kind === "rates") {
    const rtMap = new Map(roomTypes.map((t) => [t.name.toLowerCase(), t]));
    const seen = new Set<string>();
    mappedRows.forEach((d, i) => {
      const errors: string[] = [];
      const name = (d.roomType || "").trim();
      const rate = Number(d.baseRatePkr);
      if (!name) errors.push("Missing room type.");
      if (!rate || rate <= 0) errors.push("Base rate (PKR) must be > 0.");
      if (errors.length) {
        results.push({ rowIndex: i + 1, status: "error", warnings: [], errors, reason: errors.join(" "), data: d });
        return;
      }
      const existing = rtMap.get(name.toLowerCase());
      if (seen.has(name.toLowerCase()) || (existing && existing.baseRate === toPaisa(rate))) {
        results.push({ rowIndex: i + 1, status: "skip", warnings: [], errors, reason: `${name} already has rate Rs ${rate}.`, data: d });
      } else {
        seen.add(name.toLowerCase());
        results.push({
          rowIndex: i + 1,
          status: "valid",
          warnings: existing ? [`Updates ${existing.name} rate from Rs ${Math.round(existing.baseRate / 100)} to Rs ${rate}.`] : [],
          errors,
          existingId: existing?.id,
          data: d,
        });
      }
    });
  } else if (kind === "guests") {
    const byPhone = new Map<string, string>();
    const byIdNum = new Map<string, string>();
    for (const g of guests) {
      const p = validateAndNormalizePkPhone(g.phone);
      if (p.valid) byPhone.set(p.normalized, g.id);
      const dec = decryptIdNumber(g.idNumber);
      if (dec) byIdNum.set(dec.toLowerCase(), g.id);
    }
    const seenPhones = new Set<string>();

    mappedRows.forEach((d, i) => {
      const errors: string[] = [];
      const warnings: string[] = [];
      const name = (d.name || "").trim();
      const pCheck = validateAndNormalizePkPhone(d.phone);
      if (!name) errors.push("Missing guest name.");
      if (!pCheck.valid) errors.push(pCheck.error || "Invalid phone number.");

      const idType = (d.idType || "CNIC").trim();
      const idNum = (d.idNumber || "").trim();
      if (idNum) {
        const idCheck = validateGuestIdFormat(idType, idNum);
        if (!idCheck.valid && idCheck.warning) warnings.push(idCheck.warning);
      }

      if (errors.length) {
        results.push({ rowIndex: i + 1, status: "error", warnings, errors, reason: errors.join(" "), data: d });
        return;
      }

      const dupId = byPhone.get(pCheck.normalized) || (idNum ? byIdNum.get(idNum.toLowerCase()) : undefined);
      if (dupId || seenPhones.has(pCheck.normalized)) {
        if (duplicateMode === "create_new" && !seenPhones.has(pCheck.normalized)) {
          seenPhones.add(pCheck.normalized);
          results.push({ rowIndex: i + 1, status: "valid", warnings: [...warnings, "Matches existing guest — will create new profile."], errors, data: d });
        } else {
          results.push({
            rowIndex: i + 1,
            status: duplicateMode === "merge" && dupId ? "duplicate" : "skip",
            warnings,
            errors,
            existingId: dupId,
            reason: duplicateMode === "merge" && dupId ? "Matches existing guest — will merge empty fields." : "Duplicate guest (phone/ID already exists).",
            data: d,
          });
        }
      } else {
        seenPhones.add(pCheck.normalized);
        results.push({ rowIndex: i + 1, status: "valid", warnings, errors, data: d });
      }
    });
  } else if (kind === "reservations") {
    const rtByName = new Map(roomTypes.map((t) => [t.name.toLowerCase(), t]));
    const roomByNum = new Map(rooms.map((r) => [r.number.toLowerCase(), r]));
    const guestById = new Map(guests.map((g) => [g.id, g]));
    const activeRaw = reservations.filter((r) => ["confirmed", "checked_in"].includes(r.status));
    const activePool: ReservationLike[] = activeRaw.map((r) => ({ ...r, charges: [], payments: [] }));

    // Track already-imported signature: normalizedPhone|roomId|checkIn|checkOut
    const existingSigs = new Set<string>();
    for (const r of activeRaw) {
      const g = guestById.get(r.guestId);
      const p = validateAndNormalizePkPhone(g?.phone);
      if (p.valid) existingSigs.add(`${p.normalized}|${r.roomId}|${r.checkIn}|${r.checkOut}`);
    }

    mappedRows.forEach((d, i) => {
      const errors: string[] = [];
      const warnings: string[] = [];
      const guestName = (d.guestName || "").trim();
      const pCheck = validateAndNormalizePkPhone(d.phone);
      const checkIn = (d.checkIn || "").trim();
      const checkOut = (d.checkOut || "").trim();
      const roomNum = (d.roomNumber || "").trim();
      const rtName = (d.roomType || "").trim();

      if (!guestName) errors.push("Missing guest name.");
      if (!pCheck.valid) errors.push(pCheck.error || "Invalid phone.");
      if (!isIsoDate(checkIn) || !isIsoDate(checkOut) || checkOut <= checkIn) {
        errors.push("Invalid dates (must be YYYY-MM-DD and Check-Out > Check-In).");
      }

      let targetRoom = roomNum ? roomByNum.get(roomNum.toLowerCase()) : undefined;
      if (roomNum && !targetRoom) errors.push(`Unknown room "${roomNum}".`);
      if (targetRoom && targetRoom.maintenance === 1) errors.push(`Room ${targetRoom.number} is under maintenance.`);

      const targetType = targetRoom
        ? roomTypes.find((t) => t.id === targetRoom!.roomTypeId)
        : rtName
        ? rtByName.get(rtName.toLowerCase())
        : undefined;
      if (!targetRoom && !targetType) errors.push("Provide a valid Room Number or Room Type.");

      const ratePkr = d.ratePkr ? Number(d.ratePkr) : targetType ? Math.round(targetType.baseRate / 100) : 0;
      const advPkr = d.advancePaidPkr ? Number(d.advancePaidPkr) : 0;
      if (ratePkr < 0 || Number.isNaN(ratePkr)) errors.push("Invalid rate.");
      if (advPkr < 0 || Number.isNaN(advPkr)) errors.push("Invalid advance amount.");

      if (errors.length) {
        results.push({ rowIndex: i + 1, status: "error", warnings, errors, reason: errors.join(" "), data: d });
        return;
      }

      if (!targetRoom && targetType) {
        const candidates = rooms.filter((r) => r.roomTypeId === targetType.id && r.maintenance === 0);
        targetRoom = candidates.find((r) => isRoomAvailable(activePool, r.id, checkIn, checkOut));
        if (!targetRoom) {
          results.push({
            rowIndex: i + 1,
            status: "error",
            warnings,
            errors: [`No ${targetType.name} room available for ${checkIn} → ${checkOut} (overlapping).`],
            reason: `No ${targetType.name} room available for ${checkIn} → ${checkOut} (overlapping).`,
            data: d,
          });
          return;
        }
      }

      if (targetRoom) {
        const sig = `${pCheck.normalized}|${targetRoom.id}|${checkIn}|${checkOut}`;
        if (existingSigs.has(sig)) {
          results.push({
            rowIndex: i + 1,
            status: "skip",
            warnings,
            errors: [],
            reason: `Already imported (${guestName}, Room ${targetRoom.number}, ${checkIn}).`,
            data: d,
          });
          return;
        }
        if (!isRoomAvailable(activePool, targetRoom.id, checkIn, checkOut)) {
          results.push({
            rowIndex: i + 1,
            status: "error",
            warnings,
            errors: [`Overlaps existing reservation on Room ${targetRoom.number} (${checkIn} → ${checkOut}).`],
            reason: `Overlaps existing reservation on Room ${targetRoom.number} (${checkIn} → ${checkOut}).`,
            data: d,
          });
          return;
        }
        existingSigs.add(sig);
        activePool.push({
          id: `preview-${i}`,
          roomId: targetRoom.id,
          checkIn,
          checkOut,
          status: "confirmed",
          ratePerNight: toPaisa(ratePkr),
          charges: [],
          payments: [],
        });
        results.push({
          rowIndex: i + 1,
          status: "valid",
          warnings,
          errors: [],
          data: {
            ...d,
            roomId: targetRoom.id,
            roomNumber: targetRoom.number,
            ratePkr: String(ratePkr),
            advancePaidPkr: String(advPkr),
          },
        });
      }
    });
  }

  const summary = {
    total: results.length,
    valid: results.filter((r) => r.status === "valid").length,
    duplicate: results.filter((r) => r.status === "duplicate").length,
    skip: results.filter((r) => r.status === "skip").length,
    error: results.filter((r) => r.status === "error").length,
  };
  return { results, summary };
}
