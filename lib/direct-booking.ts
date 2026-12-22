import { isRoomAvailable, money, nightsBetween, toPaisa, todayISO } from "./core";
import { audit, createBooking, getHotelState } from "./data";
import {
  newId,
  nowISO,
  repo,
  type Hotel,
  type PromoCode,
  type RoomType,
} from "./db";
import { sendWhatsAppMessage } from "./whatsapp";

export type DirectPackage = {
  id: string;
  name: string;
  description: string;
  pricePerNightRs: number;
};

export type DirectBookConfig = {
  photos: string[];
  mapUrl: string;
  cancellationPolicy: string;
  depositRule: "none" | "first_night" | "percent";
  depositPercent: number;
  paymentGatewayUrl: string;
  taxPct: number;
  serviceChargePct: number;
  packages: DirectPackage[];
  roomAmenities: Record<string, string[]>;
};

export function parseDirectBookConfig(raw: string | null | undefined): DirectBookConfig {
  const def: DirectBookConfig = {
    photos: [],
    mapUrl: "",
    cancellationPolicy: "Free cancellation up to 24 hours before check-in (Placeholder — Owner to set).",
    depositRule: "none",
    depositPercent: 50,
    paymentGatewayUrl: "",
    taxPct: 0,
    serviceChargePct: 0,
    packages: [],
    roomAmenities: {},
  };
  if (!raw) return def;
  try {
    const p = JSON.parse(raw) as Partial<DirectBookConfig>;
    return {
      photos: Array.isArray(p.photos) ? p.photos.filter(Boolean) : [],
      mapUrl: String(p.mapUrl || ""),
      cancellationPolicy: String(p.cancellationPolicy || def.cancellationPolicy),
      depositRule: ["none", "first_night", "percent"].includes(String(p.depositRule))
        ? (p.depositRule as DirectBookConfig["depositRule"])
        : def.depositRule,
      depositPercent: Math.max(0, Math.min(100, Number(p.depositPercent ?? def.depositPercent))),
      paymentGatewayUrl: String(p.paymentGatewayUrl || ""),
      taxPct: Math.max(0, Math.min(100, Number(p.taxPct ?? 0))),
      serviceChargePct: Math.max(0, Math.min(100, Number(p.serviceChargePct ?? 0))),
      packages: Array.isArray(p.packages) ? p.packages : [],
      roomAmenities: p.roomAmenities && typeof p.roomAmenities === "object" ? p.roomAmenities : {},
    };
  } catch {
    return def;
  }
}

export async function expireDirectHolds(hotelId: string): Promise<void> {
  const holds = await repo.directHolds(hotelId);
  const now = nowISO();
  for (const h of holds) {
    if (h.status === "active" && h.expiresAt <= now) {
      await repo.updateDirectHoldStatus(hotelId, h.id, "expired");
    }
  }
}

export function validatePromoCode(
  promo: PromoCode | undefined,
  roomTypeId: string,
  today = todayISO()
): { valid: true } | { valid: false; error: string } {
  if (!promo || promo.active !== 1) {
    return { valid: false, error: "Promo code is invalid or inactive." };
  }
  if (promo.validFrom && today < promo.validFrom) {
    return { valid: false, error: `Promo code is not valid until ${promo.validFrom}.` };
  }
  if (promo.validTo && today > promo.validTo) {
    return { valid: false, error: `Promo code expired on ${promo.validTo}.` };
  }
  if (promo.roomTypeId && promo.roomTypeId !== roomTypeId) {
    return { valid: false, error: "Promo code does not apply to this room type." };
  }
  if (promo.usedCount >= promo.maxUses) {
    return { valid: false, error: "Promo code usage limit reached." };
  }
  return { valid: true };
}

export type DirectQuote = {
  nights: number;
  baseRoomPaisa: number;
  packagePaisa: number;
  packageName: string | null;
  discountPaisa: number;
  promoCode: string | null;
  taxPaisa: number;
  servicePaisa: number;
  totalPaisa: number;
  depositPaisa: number;
  paymentConfigured: boolean;
};

export function computeDirectQuote(
  hotel: Hotel,
  roomType: RoomType,
  checkIn: string,
  checkOut: string,
  promo?: PromoCode,
  packageId?: string | null
): { ok: true; quote: DirectQuote } | { ok: false; error: string } {
  const nights = nightsBetween(checkIn, checkOut);
  if (!nights || nights <= 0) {
    return { ok: false, error: "Check-out must be after check-in." };
  }

  const cfg = parseDirectBookConfig(hotel.directBookConfigJson);
  const baseRoomPaisa = roomType.baseRate * nights;

  const pkg = packageId ? cfg.packages.find((p) => p.id === packageId) : undefined;
  const packagePaisa = pkg ? Math.max(0, toPaisa(pkg.pricePerNightRs)) * nights : 0;
  const subtotalPaisa = baseRoomPaisa + packagePaisa;

  let discountPaisa = 0;
  let appliedPromo: string | null = null;
  if (promo) {
    const check = validatePromoCode(promo, roomType.id);
    if (!check.valid) return { ok: false, error: check.error };
    discountPaisa =
      promo.discountType === "percent"
        ? Math.round((subtotalPaisa * Math.min(100, promo.value)) / 100)
        : Math.min(subtotalPaisa, toPaisa(promo.value));
    appliedPromo = promo.code;
  }

  const afterDiscount = Math.max(0, subtotalPaisa - discountPaisa);
  const taxPaisa = Math.round((afterDiscount * cfg.taxPct) / 100);
  const servicePaisa = Math.round((afterDiscount * cfg.serviceChargePct) / 100);
  const totalPaisa = afterDiscount + taxPaisa + servicePaisa;

  const paymentConfigured = Boolean(
    (hotel.paymentAccountDetails && hotel.paymentAccountDetails.trim()) ||
      (cfg.paymentGatewayUrl && cfg.paymentGatewayUrl.trim())
  );

  let depositPaisa = 0;
  if (paymentConfigured) {
    if (cfg.depositRule === "first_night") depositPaisa = Math.min(totalPaisa, roomType.baseRate);
    else if (cfg.depositRule === "percent") depositPaisa = Math.round((totalPaisa * cfg.depositPercent) / 100);
  }

  return {
    ok: true,
    quote: {
      nights,
      baseRoomPaisa,
      packagePaisa,
      packageName: pkg?.name || null,
      discountPaisa,
      promoCode: appliedPromo,
      taxPaisa,
      servicePaisa,
      totalPaisa,
      depositPaisa,
      paymentConfigured,
    },
  };
}

export async function getPublicAvailability(hotelId: string, checkIn: string, checkOut: string) {
  await expireDirectHolds(hotelId);
  const [roomTypes, rawRooms, reservations, directHolds, waHolds] = await Promise.all([
    repo.roomTypes(hotelId),
    repo.rooms(hotelId),
    repo.reservations(hotelId),
    repo.directHolds(hotelId),
    repo.waHolds(hotelId),
  ]);

  const rooms = rawRooms.filter((r) => r.maintenance === 0);
  const activeRes = reservations
    .filter((r) => ["confirmed", "checked_in"].includes(r.status))
    .map((r) => ({ ...r, charges: [], payments: [] }));

  const holdBlocks = [
    ...directHolds.filter((h) => h.status === "active"),
    ...waHolds.filter((h) => h.status === "active"),
  ].map((h) => ({
    id: h.id,
    roomId: h.roomId,
    checkIn: h.checkIn,
    checkOut: h.checkOut,
    status: "confirmed",
    ratePerNight: 0,
    charges: [],
    payments: [],
  }));

  const combined = [...activeRes, ...holdBlocks];

  return roomTypes.map((rt) => ({
    roomTypeId: rt.id,
    available: rooms.filter((r) => r.roomTypeId === rt.id && isRoomAvailable(combined, r.id, checkIn, checkOut)).length,
  }));
}

export async function createDirectCheckoutHold(
  hotelId: string,
  input: {
    roomTypeId: string;
    checkIn: string;
    checkOut: string;
    guests?: number;
    promoCode?: string;
    packageId?: string;
  }
) {
  await expireDirectHolds(hotelId);
  const state = await getHotelState(hotelId);
  const roomType = state.roomTypes.find((rt) => rt.id === input.roomTypeId);
  if (!roomType) return { ok: false as const, status: 404, error: "Room type not found." };

  const promo = input.promoCode?.trim()
    ? await repo.promoByCode(hotelId, input.promoCode.trim())
    : undefined;
  if (input.promoCode?.trim() && !promo) {
    return { ok: false as const, status: 400, error: "Promo code not found." };
  }

  const qRes = computeDirectQuote(
    state.hotel,
    roomType,
    input.checkIn,
    input.checkOut,
    promo,
    input.packageId
  );
  if (!qRes.ok) return { ok: false as const, status: 400, error: qRes.error };

  const [directHolds, waHolds] = await Promise.all([
    repo.directHolds(hotelId),
    repo.waHolds(hotelId),
  ]);
  const holdBlocks = [
    ...directHolds.filter((h) => h.status === "active"),
    ...waHolds.filter((h) => h.status === "active"),
  ].map((h) => ({
    id: h.id,
    roomId: h.roomId,
    checkIn: h.checkIn,
    checkOut: h.checkOut,
    status: "confirmed",
    ratePerNight: 0,
    charges: [],
    payments: [],
  }));
  const combined = [...state.reservations, ...holdBlocks];

  const freeRoom = state.rooms.find(
    (r) =>
      !r.maintenance &&
      r.roomTypeId === roomType.id &&
      isRoomAvailable(combined, r.id, input.checkIn, input.checkOut)
  );
  if (!freeRoom) {
    return { ok: false as const, status: 409, error: "Sorry, no rooms of this type are available for these dates." };
  }

  const hold = {
    id: newId(),
    hotelId,
    roomTypeId: roomType.id,
    roomId: freeRoom.id,
    checkIn: input.checkIn,
    checkOut: input.checkOut,
    guests: Math.max(1, Number(input.guests || 2)),
    promoCode: qRes.quote.promoCode,
    packageId: input.packageId || null,
    totalPaisa: qRes.quote.totalPaisa,
    depositPaisa: qRes.quote.depositPaisa,
    expiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
    status: "active",
    createdAt: nowISO(),
  };

  await repo.insertDirectHold(hold);
  return { ok: true as const, hold, quote: qRes.quote, roomNumber: freeRoom.number, roomTypeName: roomType.name };
}

export async function confirmDirectBooking(
  hotelId: string,
  input: {
    holdId?: string;
    guestName: string;
    phone: string;
    checkIn: string;
    checkOut: string;
    roomTypeId: string;
    guests?: number;
    notes?: string;
    promoCode?: string;
    packageId?: string;
  }
) {
  await expireDirectHolds(hotelId);
  const state = await getHotelState(hotelId);

  let holdRoomId: string | undefined;
  let roomTypeId = input.roomTypeId;
  let checkIn = input.checkIn;
  let checkOut = input.checkOut;
  let guests = Number(input.guests || 2);
  let promoCode = input.promoCode?.trim();
  let packageId = input.packageId;

  if (input.holdId) {
    const hold = await repo.directHoldById(hotelId, input.holdId);
    if (!hold) return { ok: false as const, status: 404, error: "Checkout hold not found." };
    if (hold.status !== "active") {
      return { ok: false as const, status: 409, error: `Checkout hold is ${hold.status}. Please re-check availability.` };
    }
    holdRoomId = hold.roomId;
    roomTypeId = hold.roomTypeId;
    checkIn = hold.checkIn;
    checkOut = hold.checkOut;
    guests = hold.guests;
    promoCode = hold.promoCode || undefined;
    packageId = hold.packageId || undefined;
  }

  const roomType = state.roomTypes.find((rt) => rt.id === roomTypeId);
  if (!roomType) return { ok: false as const, status: 404, error: "Room type not found." };

  const promo = promoCode ? await repo.promoByCode(hotelId, promoCode) : undefined;
  if (promoCode && !promo) return { ok: false as const, status: 400, error: "Promo code not found." };

  const qRes = computeDirectQuote(state.hotel, roomType, checkIn, checkOut, promo, packageId);
  if (!qRes.ok) return { ok: false as const, status: 400, error: qRes.error };

  let booking: Awaited<ReturnType<typeof createBooking>>;
  try {
    booking = await createBooking(
      hotelId,
      {
        guestName: input.guestName,
        phone: input.phone,
        checkIn,
        checkOut,
        roomTypeId,
        roomId: holdRoomId,
        guests,
        source: "Direct Website",
        notes: input.notes,
      },
      "Direct booking page"
    );
  } catch (e) {
    return { ok: false as const, status: 409, error: e instanceof Error ? e.message : "Room no longer available." };
  }

  // Post package, promo discount, tax, and service charges so PMS folio matches upfront total 100%
  if (qRes.quote.packagePaisa > 0) {
    await repo.insertCharge({
      id: newId(),
      hotelId,
      reservationId: booking.reservation.id,
      label: `Package: ${qRes.quote.packageName}`,
      amount: qRes.quote.packagePaisa,
    });
  }
  if (qRes.quote.discountPaisa > 0 && promo) {
    await repo.insertCharge({
      id: newId(),
      hotelId,
      reservationId: booking.reservation.id,
      label: `Promo (${promo.code})`,
      amount: -qRes.quote.discountPaisa,
    });
    await repo.incrementPromoUse(hotelId, promo.id);
  }
  if (qRes.quote.taxPaisa > 0) {
    await repo.insertCharge({
      id: newId(),
      hotelId,
      reservationId: booking.reservation.id,
      label: "Configured Tax",
      amount: qRes.quote.taxPaisa,
    });
  }
  if (qRes.quote.servicePaisa > 0) {
    await repo.insertCharge({
      id: newId(),
      hotelId,
      reservationId: booking.reservation.id,
      label: "Service Charge",
      amount: qRes.quote.servicePaisa,
    });
  }

  if (input.holdId) {
    await repo.updateDirectHoldStatus(hotelId, input.holdId, "completed");
  }

  await audit(
    hotelId,
    { name: "Direct Website" },
    `Direct booking confirmed: ${input.guestName} (Room ${booking.room.number}, ${money(qRes.quote.totalPaisa)})`
  );

  await sendWhatsAppMessage({
    hotelId,
    reservationId: booking.reservation.id,
    phone: input.phone,
    template: "mehmaan_booking_confirmed",
    message: `Assalam-o-Alaikum ${input.guestName}! Your direct booking request at ${state.hotel.name} is received.\n• Ref: ${booking.reservation.id.slice(0, 8).toUpperCase()}\n• Room: ${roomType.name} (#${booking.room.number})\n• Dates: ${checkIn} → ${checkOut}\n• Total: ${money(qRes.quote.totalPaisa)}`,
  });

  return {
    ok: true as const,
    reservation: booking.reservation,
    room: booking.room,
    roomType: booking.roomType,
    quote: qRes.quote,
  };
}
