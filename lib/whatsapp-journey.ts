import crypto from "crypto";
import { folioTotals, isRoomAvailable, money, nightsBetween, toPaisa } from "./core";
import { audit, createBooking, getHotelState } from "./data";
import { newId, nowISO, repo, type Hotel, type WhatsAppHold, type WhatsAppLog } from "./db";
import { normalizePkPhone, sendWhatsAppMessage } from "./whatsapp";

export function isMetaApiConfigured(hotel?: Hotel | null): boolean {
  const token = Boolean(process.env.WHATSAPP_TOKEN);
  const phoneId = Boolean(hotel?.waPhoneNumberId || process.env.WHATSAPP_PHONE_ID);
  return token && phoneId;
}

export function verifyMetaSignature(
  rawBody: string,
  signatureHeader: string | null,
  secret: string | undefined
): boolean {
  if (!secret) return true; // If no app secret configured, caller must handle auth
  if (!signatureHeader || !signatureHeader.startsWith("sha256=")) return false;
  const expected = "sha256=" + crypto.createHmac("sha256", secret).update(rawBody).digest("hex");
  const a = Buffer.from(expected);
  const b = Buffer.from(signatureHeader);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

// In-memory sliding window rate limiter for outbound automation
const rateWindow = new Map<string, number[]>();
export function checkOutboundRateLimit(hotelId: string, phone: string): boolean {
  const now = Date.now();
  const cutoff = now - 60_000;
  const hKey = `h:${hotelId}`;
  const pKey = `p:${hotelId}:${normalizePkPhone(phone)}`;

  const hTimes = (rateWindow.get(hKey) || []).filter((t) => t > cutoff);
  const pTimes = (rateWindow.get(pKey) || []).filter((t) => t > cutoff);

  if (hTimes.length >= 20 || pTimes.length >= 5) return false;

  hTimes.push(now);
  pTimes.push(now);
  rateWindow.set(hKey, hTimes);
  rateWindow.set(pKey, pTimes);
  return true;
}

export async function expireStaleHolds(hotelId: string): Promise<number> {
  const holds = await repo.waHolds(hotelId);
  const now = nowISO();
  let count = 0;
  for (const h of holds) {
    if (h.status === "active" && h.expiresAt <= now) {
      await repo.updateWaHoldStatus(hotelId, h.id, "expired");
      await repo.insertAudit(
        hotelId,
        null,
        "System",
        `WhatsApp room hold expired for ${h.guestName} (${h.checkIn} → ${h.checkOut}) — room released`
      );
      count += 1;
    }
  }
  return count;
}

const SENSITIVE_RE =
  /\b(complain|complaint|dirty|ganda|kharab|broken|refund|wapas|discount|less|kam|overcharge|bad|worst|manager|dispute|shikayat|issue|problem)\b/i;

export function isSensitiveMessage(text: string): boolean {
  return SENSITIVE_RE.test(text);
}

export function parseBookingInquiry(text: string): {
  isInquiry: boolean;
  checkIn: string | null;
  checkOut: string | null;
  guests: number;
  roomHint: string | null;
  ambiguous: boolean;
} {
  const lower = text.toLowerCase();
  const isInquiry =
    /\b(room|kamra|book|booking|avail|available|rate|price|rent|karaya|stay|chahiye|chahie|quote)\b/i.test(lower);

  const dates = text.match(/\b20\d{2}-\d{2}-\d{2}\b/g) || [];
  const checkIn = dates[0] || null;
  const checkOut = dates[1] || null;

  const gMatch = lower.match(/(\d+)\s*(guest|guests|person|people|log|afraad|adult)/);
  const guests = gMatch ? Math.max(1, Math.min(10, Number(gMatch[1]))) : 2;

  let roomHint: string | null = null;
  for (const kw of ["deluxe", "standard", "executive", "family", "suite", "single", "double"]) {
    if (lower.includes(kw)) {
      roomHint = kw;
      break;
    }
  }

  const ambiguous =
    isInquiry &&
    (!checkIn || !checkOut || nightsBetween(checkIn, checkOut) <= 0 || dates.length > 2);

  return { isInquiry, checkIn, checkOut, guests, roomHint, ambiguous };
}

export async function handleIncomingWhatsAppMessage(opts: {
  hotelId: string;
  phone: string;
  guestName?: string;
  text: string;
  externalMessageId?: string | null;
}) {
  const { hotelId, phone, text } = opts;
  const guestName = (opts.guestName || "Guest").trim();
  const norm = normalizePkPhone(phone);

  // 1. Webhook deduplication
  if (opts.externalMessageId) {
    const dup = await repo.waLogByExternalId(hotelId, opts.externalMessageId);
    if (dup) {
      return { status: "deduplicated", logId: dup.id };
    }
  }

  const state = await getHotelState(hotelId);
  const hotel = state.hotel;
  if (!hotel) return { status: "hotel_not_found" };

  // 2. Expire stale holds
  await expireStaleHolds(hotelId);

  // 3. Check if conversation is in human takeover
  const existingLogs = await repo.whatsappLogs(hotelId);
  const isTakeover = existingLogs.some(
    (l) => normalizePkPhone(l.phone) === norm && l.humanTakeover === 1
  );

  // Log inbound message
  const inboundId = newId();
  await repo.insertWhatsappLog({
    id: inboundId,
    hotelId,
    reservationId: null,
    phone,
    template: "inbound_guest",
    message: text,
    direction: "inbound",
    status: "received",
    humanTakeover: isTakeover ? 1 : 0,
    externalMessageId: opts.externalMessageId ?? null,
    needsApproval: 0,
    approvedBy: null,
    createdAt: nowISO(),
  });

  // 4. Kill switch or Human takeover pauses all automation
  if (hotel.waAutomationEnabled === 0) {
    return { status: "automation_disabled_kill_switch", inboundId };
  }
  if (isTakeover) {
    return { status: "paused_human_takeover", inboundId };
  }

  // 5. Sensitivity / complaint / refund / dispute gate -> draft for staff approval
  if (isSensitiveMessage(text)) {
    const draftMsg = `Assalam-o-Alaikum ${guestName}, thank you for reaching out. Our front-desk manager is reviewing your message personally and will reply shortly.`;
    const draftId = newId();
    await repo.insertWhatsappLog({
      id: draftId,
      hotelId,
      reservationId: null,
      phone,
      template: "sensitive_handoff_draft",
      message: draftMsg,
      direction: "outbound",
      status: "pending_approval",
      humanTakeover: 0,
      needsApproval: 1,
      approvedBy: null,
      createdAt: nowISO(),
    });
    return { status: "pending_staff_approval", draftId, inboundId };
  }

  // 6. Rate limit check
  if (!checkOutboundRateLimit(hotelId, phone)) {
    return { status: "rate_limited", inboundId };
  }

  // 7. Guided booking flow (live availability + rates only)
  const inquiry = parseBookingInquiry(text);
  if (inquiry.isInquiry) {
    if (inquiry.ambiguous || !inquiry.checkIn || !inquiry.checkOut) {
      const handoffDraft = `Assalam-o-Alaikum ${guestName}, please share your exact check-in and check-out dates (YYYY-MM-DD, e.g. 2026-12-28 to 2026-12-30) and number of guests so our team can quote live availability for ${hotel.name}.`;
      const draftId = newId();
      await repo.insertWhatsappLog({
        id: draftId,
        hotelId,
        reservationId: null,
        phone,
        template: "ambiguous_inquiry_handoff",
        message: handoffDraft,
        direction: "outbound",
        status: "pending_approval",
        humanTakeover: 0,
        needsApproval: 1,
        approvedBy: null,
        createdAt: nowISO(),
      });
      return { status: "ambiguous_handoff", draftId, inboundId };
    }

    const nights = nightsBetween(inquiry.checkIn, inquiry.checkOut);
    const activeHolds = (await repo.waHolds(hotelId)).filter((h) => h.status === "active");
    const holdReservations = activeHolds.map((h) => ({
      id: h.id,
      roomId: h.roomId,
      checkIn: h.checkIn,
      checkOut: h.checkOut,
      status: "confirmed",
      ratePerNight: 0,
      charges: [],
      payments: [],
    }));
    const combined = [...state.reservations, ...holdReservations];

    const availableRooms = state.rooms.filter(
      (r) =>
        !r.maintenance &&
        r.roomType.capacity >= inquiry.guests &&
        (!inquiry.roomHint || r.roomType.name.toLowerCase().includes(inquiry.roomHint)) &&
        isRoomAvailable(combined, r.id, inquiry.checkIn!, inquiry.checkOut!)
    );

    if (availableRooms.length === 0) {
      const soldOutMsg = `Assalam-o-Alaikum ${guestName}, unfortunately we have no rooms matching your request for ${inquiry.checkIn} to ${inquiry.checkOut}. Our front desk team will check alternative options for you shortly.`;
      await sendWhatsAppMessage({
        hotelId,
        phone,
        template: "sold_out_handoff",
        message: soldOutMsg,
      });
      return { status: "sold_out_handoff", inboundId };
    }

    const chosen = availableRooms[0];
    const totalPaisa = chosen.roomType.baseRate * nights;
    const depositPaisa = Math.round(totalPaisa * 0.5);
    const holdMinutes = hotel.waHoldMinutes || 120;
    const expiresAt = new Date(Date.now() + holdMinutes * 60_000).toISOString();

    const hold: WhatsAppHold = {
      id: newId(),
      hotelId,
      phone,
      guestName,
      roomTypeId: chosen.roomType.id,
      roomId: chosen.id,
      checkIn: inquiry.checkIn,
      checkOut: inquiry.checkOut,
      guests: inquiry.guests,
      totalPaisa,
      depositAmountPaisa: depositPaisa,
      status: "active",
      expiresAt,
      reservationId: null,
      createdAt: nowISO(),
    };
    await repo.insertWaHold(hold);

    const paymentInfo = hotel.paymentAccountDetails
      ? `Deposit (${money(depositPaisa)}) details:\n${hotel.paymentAccountDetails}`
      : `Please ask front desk for JazzCash/Easypaisa/Bank transfer details for the ${money(depositPaisa)} deposit.`;

    const quoteMsg = [
      `Assalam-o-Alaikum ${guestName}! Room available at ${hotel.name}:`,
      `• Room: ${chosen.roomType.name} (Room ${chosen.number})`,
      `• Dates: ${inquiry.checkIn} → ${inquiry.checkOut} (${nights} night${nights === 1 ? "" : "s"})`,
      `• Total Rate: ${money(totalPaisa)} (${money(chosen.roomType.baseRate)}/night)`,
      `• Hold placed for ${holdMinutes} minutes (expires ${expiresAt.slice(11, 16)} UTC).`,
      paymentInfo,
      `Reply with your payment screenshot/reference and our team will confirm your booking.`,
    ].join("\n");

    await sendWhatsAppMessage({
      hotelId,
      phone,
      template: "mehmaan_quote_hold",
      message: quoteMsg,
    });
    await audit(hotelId, { name: "System" }, `WhatsApp quote & ${holdMinutes}m hold created for ${guestName} (Room ${chosen.number}, ${money(totalPaisa)})`);
    return { status: "quoted_with_hold", holdId: hold.id, inboundId };
  }

  // Non-inquiry free text -> draft polite handoff for staff approval
  const draftId = newId();
  await repo.insertWhatsappLog({
    id: draftId,
    hotelId,
    reservationId: null,
    phone,
    template: "general_reply_draft",
    message: `Assalam-o-Alaikum ${guestName}, thank you for messaging ${hotel.name}. Our team is checking this for you and will reply shortly.`,
    direction: "outbound",
    status: "pending_approval",
    humanTakeover: 0,
    needsApproval: 1,
    approvedBy: null,
    createdAt: nowISO(),
  });
  return { status: "pending_staff_approval", draftId, inboundId };
}

export async function confirmHoldDeposit(opts: {
  hotelId: string;
  holdId: string;
  session: { userId: string; name: string; role: string };
  paymentMethod: string;
  amountRs?: number;
}) {
  await expireStaleHolds(opts.hotelId);
  const hold = await repo.waHoldById(opts.hotelId, opts.holdId);
  if (!hold) return { ok: false as const, status: 404, error: "Hold not found." };
  if (hold.status !== "active") {
    return { ok: false as const, status: 409, error: `Hold is ${hold.status} and cannot be confirmed.` };
  }

  const state = await getHotelState(opts.hotelId);
  const room = state.rooms.find((r) => r.id === hold.roomId);
  if (!room) return { ok: false as const, status: 404, error: "Room not found." };

  let booking: Awaited<ReturnType<typeof createBooking>>;
  try {
    booking = await createBooking(
      opts.hotelId,
      {
        roomTypeId: hold.roomTypeId,
        roomId: hold.roomId,
        guestName: hold.guestName,
        phone: hold.phone,
        checkIn: hold.checkIn,
        checkOut: hold.checkOut,
        guests: hold.guests,
        source: "whatsapp",
        ratePerNight: room.roomType.baseRate,
      },
      opts.session.name
    );
  } catch (e) {
    return { ok: false as const, status: 409, error: e instanceof Error ? e.message : "Room no longer available." };
  }

  const paidPaisa = opts.amountRs ? toPaisa(opts.amountRs) : hold.depositAmountPaisa;
  if (paidPaisa > 0) {
    await repo.insertPayment({
      id: newId(),
      hotelId: opts.hotelId,
      reservationId: booking.reservation.id,
      method: opts.paymentMethod || "JazzCash",
      amount: paidPaisa,
      reference: `WhatsApp Hold ${hold.id.slice(0, 8)}`,
      createdById: opts.session.userId,
    });
  }

  await repo.updateWaHoldStatus(opts.hotelId, hold.id, "confirmed", booking.reservation.id);
  await sendWhatsAppMessage({
    hotelId: opts.hotelId,
    reservationId: booking.reservation.id,
    phone: hold.phone,
    template: "mehmaan_booking_confirmed",
    message: `Assalam-o-Alaikum ${hold.guestName}! Your booking at ${state.hotel.name} is CONFIRMED.\n• Room: ${room.roomType.name} (${room.number})\n• Dates: ${hold.checkIn} → ${hold.checkOut}\n• Deposit Received: ${money(paidPaisa)} (${opts.paymentMethod})`,
    isHuman: true,
  });
  await audit(
    opts.hotelId,
    opts.session,
    `WhatsApp hold confirmed with ${money(paidPaisa)} (${opts.paymentMethod}) → Reservation ${booking.reservation.id.slice(0, 8)}`
  );

  return { ok: true as const, reservationId: booking.reservation.id };
}

export type InboxThread = {
  phone: string;
  normalizedPhone: string;
  guestName: string;
  guestId: string | null;
  reservationId: string | null;
  reservationStatus: string | null;
  roomNumber: string | null;
  balancePaisa: number;
  humanTakeover: boolean;
  pendingApprovalCount: number;
  activeHold: WhatsAppHold | null;
  messages: WhatsAppLog[];
};

export async function buildUnifiedInbox(hotelId: string) {
  await expireStaleHolds(hotelId);
  const [state, holds, guests] = await Promise.all([
    getHotelState(hotelId),
    repo.waHolds(hotelId),
    repo.guests(hotelId),
  ]);

  const guestByPhone = new Map(guests.map((g) => [normalizePkPhone(g.phone), g]));
  const threadMap = new Map<string, InboxThread>();

  for (const log of state.whatsappLogs) {
    const norm = normalizePkPhone(log.phone);
    let thread = threadMap.get(norm);
    if (!thread) {
      const guest = guestByPhone.get(norm);
      const res = guest
        ? state.reservations.find((r) => r.guestId === guest.id && ["confirmed", "checked_in"].includes(r.status)) ||
          state.reservations.find((r) => r.guestId === guest.id)
        : undefined;
      const activeHold = holds.find((h) => normalizePkPhone(h.phone) === norm && h.status === "active") || null;

      thread = {
        phone: log.phone,
        normalizedPhone: norm,
        guestName: guest?.name || activeHold?.guestName || log.phone,
        guestId: guest?.id || null,
        reservationId: res?.id || null,
        reservationStatus: res?.status || null,
        roomNumber: res?.room.number || null,
        balancePaisa: res ? folioTotals(res).balance : 0,
        humanTakeover: false,
        pendingApprovalCount: 0,
        activeHold,
        messages: [],
      };
      threadMap.set(norm, thread);
    }
    if (log.humanTakeover === 1) thread.humanTakeover = true;
    if (log.needsApproval === 1) thread.pendingApprovalCount += 1;
    thread.messages.push(log);
  }

  for (const t of threadMap.values()) {
    t.messages.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }

  return {
    metaConfigured: isMetaApiConfigured(state.hotel),
    automationEnabled: state.hotel.waAutomationEnabled !== 0,
    holdMinutes: state.hotel.waHoldMinutes || 120,
    holds,
    threads: Array.from(threadMap.values()),
  };
}
