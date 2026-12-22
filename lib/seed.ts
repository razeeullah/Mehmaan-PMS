import { repo, newId, nowISO, transaction, type Hotel } from "./db";
import { hashPassword } from "./auth";
import { addDays, todayISO, toPaisa, nightsBetween } from "./core";

let cachedHotel: Hotel | null = null;

// Seeds the pilot hotel (Grand Montis, real published rates; demo guests/rooms)
// plus demo staff logins. Runs once; safe to call on every request.
export async function ensureSeed(): Promise<Hotel> {
  if (cachedHotel) return cachedHotel;
  const existing = await repo.hotelBySlug("grand-montis");
  if (existing) {
    cachedHotel = existing;
    return existing;
  }

  return transaction(async () => {
    const hotel: Hotel = {
      id: newId(), slug: "grand-montis", name: "Grand Montis Hotel (pilot)",
      city: "Thandiani, Abbottabad", address: "Main Thandiani Road, Gali Banian, Abbottabad",
      phone: "+92 335 0000996", whatsapp: "+92 335 0000996", currency: "PKR",
      checkInTime: "14:00", checkOutTime: "12:00", createdAt: nowISO(),
    };
    await repo.insertHotel(hotel);

    const users: [string, string, string, string][] = [
      ["Owner", "owner@mehmaan.pk", "owner123", "OWNER"],
      ["Front Desk", "desk@mehmaan.pk", "desk123", "FRONT_DESK"],
      ["Housekeeping", "housekeeping@mehmaan.pk", "clean123", "HOUSEKEEPING"],
    ];
    for (const [name, email, password, role] of users) {
      await repo.insertUser({ id: newId(), hotelId: hotel.id, name, email, passwordHash: hashPassword(password), role });
    }

    const typeDefs: [string, number, number][] = [
      ["Standard", 9500, 2], ["Deluxe", 14500, 2],
      ["Royal Suite", 9000, 2], ["Family Executive", 28000, 4],
    ];
    const types: Record<string, { id: string; baseRate: number }> = {};
    for (const [name, rate, capacity] of typeDefs) {
      const t = { id: newId(), hotelId: hotel.id, name, baseRate: toPaisa(rate), capacity };
      await repo.insertRoomType(t);
      types[name] = t;
    }

    const roomDefs: [string, string, string, number][] = [
      ["101", "Standard", "clean", 0], ["102", "Standard", "dirty", 0],
      ["103", "Standard", "clean", 0], ["201", "Deluxe", "clean", 0],
      ["202", "Deluxe", "inspected", 0], ["203", "Deluxe", "dirty", 0],
      ["301", "Royal Suite", "clean", 0], ["302", "Royal Suite", "clean", 0],
      ["401", "Family Executive", "inspected", 0], ["402", "Family Executive", "clean", 1],
    ];
    const rooms: Record<string, { id: string }> = {};
    for (const [number, typeName, housekeeping, maintenance] of roomDefs) {
      const room = {
        id: newId(), hotelId: hotel.id, roomTypeId: types[typeName].id,
        number, floor: number[0], housekeeping, maintenance,
      };
      await repo.insertRoom(room);
      rooms[number] = room;
    }

    const t = todayISO();
    const demo: {
      guest: string; phone: string; room: string; type: string;
      inOff: number; outOff: number; status: string; source: string;
      extra?: [string, number][]; payments?: [string, number][];
    }[] = [
      { guest: "Demo Guest A", phone: "0300-0000001", room: "201", type: "Deluxe", inOff: -1, outOff: 1, status: "checked_in", source: "WhatsApp", extra: [["Restaurant", 3200]], payments: [["Cash", 14500]] },
      { guest: "Demo Guest B", phone: "0300-0000002", room: "401", type: "Family Executive", inOff: 0, outOff: 2, status: "confirmed", source: "Direct website", payments: [["Bank transfer", 28000]] },
      { guest: "Demo Guest C", phone: "0300-0000003", room: "101", type: "Standard", inOff: 0, outOff: 1, status: "confirmed", source: "Walk-in" },
      { guest: "Demo Guest D", phone: "0300-0000004", room: "301", type: "Royal Suite", inOff: -2, outOff: 0, status: "checked_in", source: "Phone", extra: [["Laundry", 900]], payments: [["JazzCash", 18000]] },
      { guest: "Demo Guest E", phone: "0300-0000005", room: "202", type: "Deluxe", inOff: 1, outOff: 3, status: "confirmed", source: "WhatsApp" },
    ];

    for (const d of demo) {
      const guest = { id: newId(), hotelId: hotel.id, name: d.guest, phone: d.phone, email: null };
      await repo.insertGuest(guest);
      const checkIn = addDays(t, d.inOff), checkOut = addDays(t, d.outOff);
      const rate = types[d.type].baseRate;
      const reservation = {
        id: newId(), hotelId: hotel.id, roomId: rooms[d.room].id, guestId: guest.id,
        checkIn, checkOut, guests: d.type === "Family Executive" ? 4 : 2,
        status: d.status, source: d.source, ratePerNight: rate, createdAt: nowISO(),
      };
      await repo.insertReservation(reservation);
      await repo.insertCharge({
        id: newId(), hotelId: hotel.id, reservationId: reservation.id,
        label: `Room ${nightsBetween(checkIn, checkOut)} night(s)`,
        amount: rate * nightsBetween(checkIn, checkOut),
      });
      for (const [label, amount] of d.extra || []) {
        await repo.insertCharge({ id: newId(), hotelId: hotel.id, reservationId: reservation.id, label, amount: toPaisa(amount) });
      }
      for (const [method, amount] of d.payments || []) {
        await repo.insertPayment({ id: newId(), hotelId: hotel.id, reservationId: reservation.id, method, amount: toPaisa(amount) });
      }
    }

    await repo.insertAudit(hotel.id, null, "System", "Pilot workspace seeded");
    cachedHotel = hotel;
    return hotel;
  });
}
