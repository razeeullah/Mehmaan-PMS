// Domain logic shared across pages and API routes.
// Money in the database is integer paisa; UI shows rupees.

export const DAY = 86400000;
export const toDate = (s: string) => new Date(s + "T00:00:00");
export const iso = (d: Date) =>
  d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
export const addDays = (s: string, n: number) => iso(new Date(toDate(s).getTime() + n * DAY));
export const todayISO = () => iso(new Date());
export const nightsBetween = (a: string, b: string) => Math.round((toDate(b).getTime() - toDate(a).getTime()) / DAY);
export const money = (paisa: number) => "Rs " + Math.round(paisa / 100).toLocaleString("en-PK");
export const toPaisa = (rupees: number) => Math.round(rupees * 100);

// Half-open intervals [checkIn, checkOut): checkout day can be re-sold.
export function overlaps(aIn: string, aOut: string, bIn: string, bOut: string) {
  return aIn < bOut && bIn < aOut;
}

export type ReservationLike = {
  id: string; roomId: string; checkIn: string; checkOut: string; status: string;
  ratePerNight: number;
  charges: { amount: number }[];
  payments: { amount: number }[];
};

export function isRoomAvailable(reservations: ReservationLike[], roomId: string, checkIn: string, checkOut: string) {
  return !reservations.some(
    (r) => r.roomId === roomId && ["confirmed", "checked_in"].includes(r.status) &&
      overlaps(checkIn, checkOut, r.checkIn, r.checkOut)
  );
}

export function folioTotals(r: ReservationLike) {
  const charges = r.charges.reduce((s, c) => s + c.amount, 0);
  const paid = r.payments.reduce((s, p) => s + p.amount, 0);
  return { charges, paid, balance: charges - paid };
}

export function kpis(
  rooms: { id: string; maintenance: boolean; housekeeping: string }[],
  reservations: ReservationLike[],
  date: string
) {
  const sellable = rooms.filter((r) => !r.maintenance);
  const inHouse = reservations.filter(
    (r) => r.status === "checked_in" || (r.status === "confirmed" && r.checkIn <= date && date < r.checkOut)
  );
  const occupied = new Set(inHouse.map((r) => r.roomId)).size;
  const roomRevenue = inHouse.reduce((s, r) => s + r.ratePerNight, 0);
  return {
    totalRooms: sellable.length,
    occupied,
    occupancyPct: sellable.length ? Math.round((occupied / sellable.length) * 100) : 0,
    roomRevenue,
    adr: occupied ? Math.round(roomRevenue / occupied) : 0,
    revpar: sellable.length ? Math.round(roomRevenue / sellable.length) : 0,
    arrivals: reservations.filter((r) => r.checkIn === date && r.status === "confirmed").length,
    departures: reservations.filter((r) => r.checkOut === date && r.status === "checked_in").length,
    outstanding: reservations
      .filter((r) => ["confirmed", "checked_in"].includes(r.status))
      .reduce((s, r) => s + Math.max(0, folioTotals(r).balance), 0),
    dirty: rooms.filter((r) => r.housekeeping === "dirty").length,
  };
}

export function pricingSuggestions(
  roomTypes: { id: string; name: string; baseRate: number }[],
  rooms: { id: string; roomTypeId: string; maintenance: boolean }[],
  reservations: ReservationLike[],
  date: string
) {
  return roomTypes.map((type) => {
    const typeRooms = rooms.filter((r) => r.roomTypeId === type.id && !r.maintenance);
    const free = typeRooms.filter((room) => isRoomAvailable(reservations, room.id, date, addDays(date, 1))).length;
    const occ = typeRooms.length ? 1 - free / typeRooms.length : 0;
    let delta = 0, reason = "Demand looks normal — hold rate.";
    if (occ >= 0.8) { delta = 0.15; reason = "Almost sold out tonight — raise rate, scarcity is real."; }
    else if (occ >= 0.6) { delta = 0.08; reason = "Strong demand — small increase is safe."; }
    else if (occ <= 0.25) { delta = -0.1; reason = "Low occupancy — discount to fill rooms rather than leave them empty."; }
    return {
      roomTypeId: type.id,
      roomType: type.name, current: type.baseRate,
      suggested: Math.round((type.baseRate * (1 + delta)) / 10000) * 10000,
      occupancyPct: Math.round(occ * 100), reason,
    };
  });
}

export function ownerBriefing(
  hotelName: string,
  rooms: { id: string; maintenance: boolean; housekeeping: string }[],
  reservations: ReservationLike[],
  date: string
) {
  const k = kpis(rooms, reservations, date);
  return [
    `Assalam-o-Alaikum. ${hotelName} today: ${k.occupied}/${k.totalRooms} rooms occupied (${k.occupancyPct}%).`,
    `Room revenue tonight: ${money(k.roomRevenue)} · ADR ${money(k.adr)} · RevPAR ${money(k.revpar)}.`,
    `${k.arrivals} arrival(s) expected, ${k.departures} departure(s) due.`,
    k.outstanding > 0 ? `Outstanding guest balances: ${money(k.outstanding)} — collect before checkout.` : "No outstanding guest balances.",
    k.dirty > 0 ? `${k.dirty} room(s) still dirty — housekeeping needs a push before check-in time.` : "All rooms clean or inspected.",
  ].join("\n");
}

// Demo WhatsApp reply generator. Production replaces intent matching with an LLM
// grounded in live availability; it must never confirm a booking/payment by itself.
export function whatsappDraft(
  hotel: { name: string; address: string },
  roomTypes: { id: string; name: string; baseRate: number }[],
  rooms: { id: string; roomTypeId: string; maintenance: boolean }[],
  reservations: ReservationLike[],
  message: string,
  date: string
) {
  const msg = (message || "").toLowerCase();
  if (/price|rate|rent|kitna|charges/.test(msg)) {
    const list = roomTypes.map((t) => `• ${t.name}: ${money(t.baseRate)}/night`).join("\n");
    return `Assalam-o-Alaikum! Our room rates are:\n${list}\nPlease share your check-in and check-out dates and number of guests, and I will confirm availability.`;
  }
  if (/available|room|booking|book|khali/.test(msg)) {
    const free = rooms.filter((r) => !r.maintenance && isRoomAvailable(reservations, r.id, date, addDays(date, 1)));
    if (!free.length) return "Assalam-o-Alaikum! We are fully booked for tonight. Please share your dates and I will check the next available option for you.";
    const types = [...new Set(free.map((r) => roomTypes.find((t) => t.id === r.roomTypeId)?.name))].join(", ");
    return `Assalam-o-Alaikum! Yes, rooms are available tonight (${types}). Please share your name, check-in/check-out dates and number of guests to hold a room.`;
  }
  if (/location|address|kahan|where/.test(msg)) {
    return `Assalam-o-Alaikum! We are located at ${hotel.address}. I can share the Google Maps pin here — would you like directions as well?`;
  }
  return "Assalam-o-Alaikum! Thank you for messaging us. Please tell me your check-in date, check-out date and number of guests, and I will help you with rooms and rates.";
}

export function validateGuestIdFormat(idType: string, idNumber: string): { valid: boolean; warning?: string } {
  const clean = (idNumber || "").trim();
  if (!clean) return { valid: false, warning: "No CNIC/Passport number entered." };
  if (idType === "Passport") {
    if (/^[A-Z0-9]{6,12}$/i.test(clean)) return { valid: true };
    return { valid: false, warning: "Passport usually has 6–12 letters/digits (e.g. AB1234567)." };
  }
  if (/^\d{5}-\d{7}-\d$/.test(clean) || /^\d{13}$/.test(clean)) return { valid: true };
  return { valid: false, warning: "CNIC format is usually 35202-1234567-1 (13 digits)." };
}
