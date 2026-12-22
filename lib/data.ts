import { repo, newId, nowISO, transaction } from "./db";
import { ensureSeed } from "./seed";
import { isRoomAvailable, nightsBetween } from "./core";

// All queries are scoped by hotelId (tenant isolation).
export function getHotelState(hotelId: string) {
  ensureSeed();
  const hotel = repo.hotelById(hotelId);
  if (!hotel) throw new Error("Hotel not found.");
  const roomTypes = repo.roomTypes(hotelId);
  const typeById = new Map(roomTypes.map((t) => [t.id, t]));
  const rooms = repo.rooms(hotelId).map((room) => ({
    ...room,
    maintenance: room.maintenance === 1,
    roomType: typeById.get(room.roomTypeId)!,
  }));
  const roomById = new Map(rooms.map((r) => [r.id, r]));
  const charges = repo.charges(hotelId);
  const payments = repo.payments(hotelId);
  const reservations = repo.reservations(hotelId).map((r) => ({
    ...r,
    guest: repo.guestById(r.guestId)!,
    room: roomById.get(r.roomId)!,
    charges: charges.filter((c) => c.reservationId === r.id),
    payments: payments.filter((p) => p.reservationId === r.id),
  }));
  const audit = repo.auditLogs(hotelId, 20).map((a) => ({
    ...a,
    createdAt: new Date(a.createdAt),
  }));
  return { hotel, roomTypes, rooms, reservations, audit };
}

export function audit(hotelId: string, actor: { userId?: string; name: string }, action: string) {
  repo.insertAudit(hotelId, actor.userId ?? null, actor.name, action);
}

export type NewBooking = {
  guestName: string; phone: string; checkIn: string; checkOut: string;
  roomTypeId: string; guests: number; source: string;
  roomId?: string; ratePerNight?: number; notes?: string;
};

// Creates a booking inside a transaction after re-checking availability,
// so two simultaneous requests cannot double-book the same room.
export function createBooking(hotelId: string, input: NewBooking, actorName: string) {
  if (!input.guestName?.trim() || !input.phone?.trim()) throw new Error("Guest name and phone are required.");
  if (!input.checkIn || !input.checkOut || input.checkOut <= input.checkIn) {
    throw new Error("Check-out must be after check-in.");
  }

  return transaction(() => {
    const roomType = repo.roomTypeById(hotelId, input.roomTypeId);
    if (!roomType) throw new Error("Room type not found.");
    const existing = repo.reservations(hotelId)
      .filter((r) => ["confirmed", "checked_in"].includes(r.status))
      .map((r) => ({ ...r, charges: [], payments: [] }));

    let free;
    if (input.roomId) {
      const candidate = repo.roomById(hotelId, input.roomId);
      if (!candidate || candidate.maintenance === 1) throw new Error("Selected room is unavailable.");
      if (!isRoomAvailable(existing, candidate.id, input.checkIn, input.checkOut)) {
        throw new Error(`Room ${candidate.number} is already booked for those dates.`);
      }
      free = candidate;
    } else {
      const rooms = repo.rooms(hotelId).filter((r) => r.roomTypeId === roomType.id && r.maintenance === 0);
      free = rooms.find((room) => isRoomAvailable(existing, room.id, input.checkIn, input.checkOut));
    }
    if (!free) throw new Error("No room of this type available for those dates.");

    const guest = { id: newId(), hotelId, name: input.guestName.trim(), phone: input.phone.trim(), email: null };
    repo.insertGuest(guest);
    const nights = nightsBetween(input.checkIn, input.checkOut);
    const rate = input.ratePerNight && input.ratePerNight > 0 ? input.ratePerNight : roomType.baseRate;
    const reservation = {
      id: newId(), hotelId, roomId: free.id, guestId: guest.id,
      checkIn: input.checkIn, checkOut: input.checkOut,
      guests: Math.max(1, input.guests || 2), status: "confirmed",
      source: input.source, ratePerNight: rate, notes: input.notes?.trim() || null, createdAt: nowISO(),
    };
    repo.insertReservation(reservation);
    repo.insertCharge({
      id: newId(), hotelId, reservationId: reservation.id,
      label: `Room ${nights} night(s)`, amount: rate * nights,
    });
    repo.insertAudit(
      hotelId, null, actorName,
      `Booking created: ${guest.name}, Room ${free.number}, ${input.checkIn} → ${input.checkOut}`
    );
    return { reservation, room: free, roomType };
  });
}
