import { repo, newId, nowISO, transaction } from "./db";
import { ensureSeed } from "./seed";
import { isRoomAvailable, kpis, nightsBetween } from "./core";
import { encryptIdNumber, maskIdNumber } from "./crypto";

// All queries are scoped by hotelId (tenant isolation).
export async function getHotelState(hotelId: string) {
  await ensureSeed();
  const hotel = await repo.hotelById(hotelId);
  if (!hotel) throw new Error("Hotel not found.");
  const [roomTypes, rawRooms, charges, payments, rawReservations, rawAudit, guests, tasks, whatsappLogs] = await Promise.all([
    repo.roomTypes(hotelId),
    repo.rooms(hotelId),
    repo.charges(hotelId),
    repo.payments(hotelId),
    repo.reservations(hotelId),
    repo.auditLogs(hotelId, 30),
    repo.guests(hotelId),
    repo.guestTasks(hotelId),
    repo.whatsappLogs(hotelId),
  ]);

  const typeById = new Map(roomTypes.map((t) => [t.id, t]));
  const rooms = rawRooms.map((room) => ({
    ...room,
    maintenance: room.maintenance === 1,
    roomType: typeById.get(room.roomTypeId)!,
  }));
  const roomById = new Map(rooms.map((r) => [r.id, r]));
  const guestById = new Map(
    guests.map((g) => [g.id, { ...g, idNumber: maskIdNumber(g.idNumber) }])
  );
  const chargesByRes = new Map<string, typeof charges>();
  for (const c of charges) {
    const list = chargesByRes.get(c.reservationId);
    if (list) list.push(c);
    else chargesByRes.set(c.reservationId, [c]);
  }
  const paymentsByRes = new Map<string, typeof payments>();
  for (const p of payments) {
    const list = paymentsByRes.get(p.reservationId);
    if (list) list.push(p);
    else paymentsByRes.set(p.reservationId, [p]);
  }

  const reservations = rawReservations.map((r) => ({
    ...r,
    guest: guestById.get(r.guestId)!,
    room: roomById.get(r.roomId)!,
    charges: chargesByRes.get(r.id) ?? [],
    payments: paymentsByRes.get(r.id) ?? [],
  }));
  const audit = rawAudit.map((a) => ({
    ...a,
    createdAt: new Date(a.createdAt),
  }));
  return { hotel, roomTypes, rooms, reservations, audit, tasks, whatsappLogs };
}

export async function getOwnerPortfolio(userId: string, date: string) {
  await ensureSeed();
  const memberships = await repo.userHotels(userId);
  const properties = await Promise.all(
    memberships.map(async (m) => {
      const state = await getHotelState(m.hotelId);
      const k = kpis(state.rooms, state.reservations, date);
      return {
        hotelId: m.hotelId,
        name: state.hotel.name,
        city: state.hotel.city,
        role: m.role,
        ...k,
      };
    })
  );
  return properties;
}

export async function audit(hotelId: string, actor: { userId?: string; name: string }, action: string) {
  await repo.insertAudit(hotelId, actor.userId ?? null, actor.name, action);
}

export type NewBooking = {
  guestName: string; phone: string; checkIn: string; checkOut: string;
  roomTypeId: string; guests: number; source: string;
  roomId?: string; ratePerNight?: number; notes?: string;
  idType?: string; idNumber?: string; idConsent?: boolean;
  nationality?: string; city?: string; vehicleNumber?: string;
  idOverrideReason?: string; autoCheckIn?: boolean;
  existingGuestId?: string; idImageData?: string;
  advanceAmountRs?: number; advanceMethod?: string;
};

export async function createBooking(hotelId: string, input: NewBooking, actorName: string) {
  if (!input.guestName?.trim() || !input.phone?.trim()) throw new Error("Guest name and phone are required.");
  if (!input.checkIn || !input.checkOut || input.checkOut <= input.checkIn) {
    throw new Error("Check-out must be after check-in.");
  }

  return transaction(async () => {
    const roomType = await repo.roomTypeById(hotelId, input.roomTypeId);
    if (!roomType) throw new Error("Room type not found.");
    const existing = (await repo.reservations(hotelId))
      .filter((r) => ["confirmed", "checked_in"].includes(r.status))
      .map((r) => ({ ...r, charges: [], payments: [] }));

    let free;
    if (input.roomId) {
      const candidate = await repo.roomById(hotelId, input.roomId);
      if (!candidate || candidate.maintenance === 1) throw new Error("Selected room is unavailable.");
      if (!isRoomAvailable(existing, candidate.id, input.checkIn, input.checkOut)) {
        throw new Error(`Room ${candidate.number} is already booked for those dates.`);
      }
      free = candidate;
    } else {
      const rooms = (await repo.rooms(hotelId)).filter((r) => r.roomTypeId === roomType.id && r.maintenance === 0);
      free = rooms.find((room) => isRoomAvailable(existing, room.id, input.checkIn, input.checkOut));
    }
    if (!free) throw new Error("No room of this type available for those dates.");

    const encryptedId = input.idNumber ? encryptIdNumber(input.idNumber) : null;
    const validImage = input.idImageData && input.idImageData.startsWith("data:image/") && input.idImageData.length <= 500_000
      ? input.idImageData
      : null;

    let guest = input.existingGuestId ? await repo.guestById(input.existingGuestId) : undefined;
    if (guest && guest.hotelId !== hotelId) guest = undefined;

    if (guest) {
      if (encryptedId || input.idType) {
        await repo.updateGuestDetails(guest.id, guest.email, input.idType || guest.idType || "CNIC", encryptedId || guest.idNumber || null);
      }
      if (validImage) {
        await repo.setGuestIdImage(hotelId, guest.id, validImage);
      }
    } else {
      guest = {
        id: newId(),
        hotelId,
        name: input.guestName.trim(),
        phone: input.phone.trim(),
        email: null,
        idType: input.idType || (encryptedId ? "CNIC" : null),
        idNumber: encryptedId,
        nationality: input.nationality?.trim() || "Pakistani",
        city: input.city?.trim() || null,
        idImageData: validImage,
      };
      await repo.insertGuest(guest);
    }
    const nights = nightsBetween(input.checkIn, input.checkOut);
    const rate = input.ratePerNight && input.ratePerNight > 0 ? input.ratePerNight : roomType.baseRate;
    const status = input.autoCheckIn ? "checked_in" : "confirmed";
    const ts = nowISO();
    const reservation = {
      id: newId(), hotelId, roomId: free.id, guestId: guest.id,
      checkIn: input.checkIn, checkOut: input.checkOut,
      guests: Math.max(1, input.guests || 2), status,
      source: input.source, ratePerNight: rate, notes: input.notes?.trim() || null,
      idConsent: input.idConsent ? 1 : 0,
      vehicleNumber: input.vehicleNumber?.trim() || null,
      checkInAt: input.autoCheckIn ? ts : null,
      checkOutAt: null,
      idOverrideReason: input.idOverrideReason?.trim() || null,
      createdAt: ts,
    };
    await repo.insertReservation(reservation);
    await repo.insertCharge({
      id: newId(), hotelId, reservationId: reservation.id,
      label: `Room ${nights} night(s)`, amount: rate * nights,
    });
    const advPaisa = input.advanceAmountRs && input.advanceAmountRs > 0 ? Math.round(input.advanceAmountRs * 100) : 0;
    if (advPaisa > 0) {
      await repo.insertPayment({
        id: newId(),
        hotelId,
        reservationId: reservation.id,
        method: input.advanceMethod || "Cash",
        amount: advPaisa,
        reference: "Check-in advance",
      });
    }
    await repo.insertAudit(
      hotelId, null, actorName,
      `${input.autoCheckIn ? "30s Digital Check-in" : "Booking created"}: ${guest.name}, Room ${free.number}, ${input.checkIn} → ${input.checkOut}${input.idOverrideReason ? ` (ID override: ${input.idOverrideReason.trim()})` : ""}`
    );
    return { reservation, room: free, roomType, guest };
  });
}
