import crypto from "crypto";
import { repo, newId, nowISO, transaction, type Hotel } from "./db";
import { hashPassword } from "./auth";
import { addDays, todayISO, toPaisa, nightsBetween } from "./core";
import { encryptIdNumber } from "./crypto";

let cachedHotel: Hotel | null = null;

// Seeds the pilot hotel (Grand Montis, real published rates; demo guests/rooms)
// plus a second demo property for multi-property owner switching.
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
      checkInTime: "14:00", checkOutTime: "12:00",
      wifiSsid: "GrandMontis_Guest", wifiPassword: "Montis@2026",
      googleReviewUrl: "https://g.page/r/grand-montis-demo/review",
      idRetentionDays: 90, registerFormat: "standard",
      createdAt: nowISO(),
    };
    await repo.insertHotel(hotel);

    const ownerPass = process.env.DEMO_OWNER_PASSWORD || crypto.randomBytes(16).toString("hex");
    const deskPass = process.env.DEMO_DESK_PASSWORD || crypto.randomBytes(16).toString("hex");
    const hkPass = process.env.DEMO_HK_PASSWORD || crypto.randomBytes(16).toString("hex");

    // Synthetic demo sandbox tenant — strictly isolated from any real/pilot hotel data.
    const demoHotel: Hotel = {
      id: newId(), slug: "demo-sandbox", name: "Demo Horizon Hotel (Synthetic)",
      city: "Lahore (Demo)", address: "12-B Demo Boulevard, Gulberg",
      phone: "+92 300 0000000", whatsapp: "+92 300 0000000", currency: "PKR",
      checkInTime: "14:00", checkOutTime: "12:00",
      wifiSsid: "DemoHorizon_Guest", wifiPassword: "DemoGuestPassword",
      googleReviewUrl: null,
      idRetentionDays: 90, registerFormat: "standard",
      createdAt: nowISO(),
    };
    await repo.insertHotel(demoHotel);

    const ownerId = newId();
    const users: [string, string, string, string, string][] = [
      [ownerId, "Demo Owner", "owner@mehmaan.pk", ownerPass, "OWNER"],
      [newId(), "Demo Front Desk", "desk@mehmaan.pk", deskPass, "FRONT_DESK"],
      [newId(), "Demo Housekeeping", "housekeeping@mehmaan.pk", hkPass, "HOUSEKEEPING"],
    ];
    for (const [id, name, email, password, role] of users) {
      await repo.insertUser({ id, hotelId: demoHotel.id, name, email, passwordHash: hashPassword(password), role });
      await repo.insertUserHotel({ userId: id, hotelId: demoHotel.id, role });
    }
    const demoType = { id: newId(), hotelId: demoHotel.id, name: "Demo Standard", baseRate: toPaisa(8000), capacity: 2 };
    await repo.insertRoomType(demoType);
    for (const num of ["D101", "D102", "D103"]) {
      await repo.insertRoom({ id: newId(), hotelId: demoHotel.id, roomTypeId: demoType.id, number: num, floor: "1", housekeeping: "clean", maintenance: 0 });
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
      guest: string; phone: string; idNum: string; room: string; type: string;
      inOff: number; outOff: number; status: string; source: string;
      extra?: [string, number][]; payments?: [string, number][];
    }[] = [
      { guest: "Demo Guest A", phone: "0300-0000001", idNum: "13101-1234567-1", room: "201", type: "Deluxe", inOff: -1, outOff: 1, status: "checked_in", source: "WhatsApp", extra: [["Restaurant", 3200]], payments: [["Cash", 14500]] },
      { guest: "Demo Guest B", phone: "0300-0000002", idNum: "35202-9876543-2", room: "401", type: "Family Executive", inOff: 0, outOff: 2, status: "confirmed", source: "Direct website", payments: [["Bank transfer", 28000]] },
      { guest: "Demo Guest C", phone: "0300-0000003", idNum: "61101-4455667-3", room: "101", type: "Standard", inOff: 0, outOff: 1, status: "confirmed", source: "Walk-in" },
      { guest: "Demo Guest D", phone: "0300-0000004", idNum: "42101-7788990-4", room: "301", type: "Royal Suite", inOff: -2, outOff: 0, status: "checked_in", source: "Phone", extra: [["Laundry", 900]], payments: [["JazzCash", 18000]] },
      { guest: "Demo Guest E", phone: "0300-0000005", idNum: "37405-2233445-5", room: "202", type: "Deluxe", inOff: 1, outOff: 3, status: "confirmed", source: "WhatsApp" },
    ];

    for (const d of demo) {
      const guest = {
        id: newId(), hotelId: hotel.id, name: d.guest, phone: d.phone,
        email: null, idType: "CNIC", idNumber: encryptIdNumber(d.idNum),
      };
      await repo.insertGuest(guest);
      const checkIn = addDays(t, d.inOff), checkOut = addDays(t, d.outOff);
      const rate = types[d.type].baseRate;
      const reservation = {
        id: newId(), hotelId: hotel.id, roomId: rooms[d.room].id, guestId: guest.id,
        checkIn, checkOut, guests: d.type === "Family Executive" ? 4 : 2,
        status: d.status, source: d.source, ratePerNight: rate, idConsent: 1, createdAt: nowISO(),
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

    // Second synthetic demo property for multi-property owner switching
    const hotel2: Hotel = {
      id: newId(), slug: "alpine-crest", name: "Alpine Crest Resort (demo)",
      city: "Murree", address: "Kashmir Point Road, Murree",
      phone: "+92 300 0000888", whatsapp: "+92 300 0000888", currency: "PKR",
      checkInTime: "14:00", checkOutTime: "12:00",
      wifiSsid: "AlpineCrest_Guest", wifiPassword: "Murree@2026",
      googleReviewUrl: "https://g.page/r/alpine-crest-demo/review",
      idRetentionDays: 90, registerFormat: "standard",
      createdAt: nowISO(),
    };
    await repo.insertHotel(hotel2);
    await repo.insertUserHotel({ userId: ownerId, hotelId: hotel2.id, role: "OWNER" });

    const h2Type = { id: newId(), hotelId: hotel2.id, name: "Pine View Deluxe", baseRate: toPaisa(16500), capacity: 2 };
    const h2Suite = { id: newId(), hotelId: hotel2.id, name: "Valley Suite", baseRate: toPaisa(24000), capacity: 4 };
    await repo.insertRoomType(h2Type);
    await repo.insertRoomType(h2Suite);

    const h2Rooms = [
      { id: newId(), hotelId: hotel2.id, roomTypeId: h2Type.id, number: "M1", floor: "1", housekeeping: "inspected", maintenance: 0 },
      { id: newId(), hotelId: hotel2.id, roomTypeId: h2Type.id, number: "M2", floor: "1", housekeeping: "clean", maintenance: 0 },
      { id: newId(), hotelId: hotel2.id, roomTypeId: h2Suite.id, number: "M3", floor: "2", housekeeping: "clean", maintenance: 0 },
    ];
    for (const r of h2Rooms) await repo.insertRoom(r);

    const h2Guest = {
      id: newId(), hotelId: hotel2.id, name: "Demo Guest Murree", phone: "0321-0000009",
      email: null, idType: "CNIC", idNumber: encryptIdNumber("37405-9988776-1"),
    };
    await repo.insertGuest(h2Guest);
    const h2Res = {
      id: newId(), hotelId: hotel2.id, roomId: h2Rooms[0].id, guestId: h2Guest.id,
      checkIn: t, checkOut: addDays(t, 2), guests: 2, status: "checked_in",
      source: "Direct website", ratePerNight: h2Type.baseRate, idConsent: 1, createdAt: nowISO(),
    };
    await repo.insertReservation(h2Res);
    await repo.insertCharge({ id: newId(), hotelId: hotel2.id, reservationId: h2Res.id, label: "Room 2 night(s)", amount: h2Type.baseRate * 2 });
    await repo.insertPayment({ id: newId(), hotelId: hotel2.id, reservationId: h2Res.id, method: "Card", amount: h2Type.baseRate });

    cachedHotel = hotel;
    return hotel;
  });
}
