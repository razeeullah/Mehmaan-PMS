import { newId, nowISO, repo, type Hotel, type Reservation } from "./db";
import { money } from "./core";
import { signStayToken } from "./crypto";

export function normalizePkPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("0")) return "92" + digits.slice(1);
  if (digits.startsWith("92")) return digits;
  return digits;
}

export function stayPortalPath(reservationId: string): string {
  return `/stay/${reservationId}?t=${signStayToken(reservationId)}`;
}

export async function sendWhatsAppMessage(opts: {
  hotelId: string;
  reservationId?: string | null;
  phone: string;
  template: string;
  message: string;
  isHuman?: boolean;
}) {
  const logs = await repo.whatsappLogs(opts.hotelId);
  const norm = normalizePkPhone(opts.phone);
  const paused = !opts.isHuman && logs.some(
    (l) => normalizePkPhone(l.phone) === norm && l.humanTakeover === 1
  );

  let status = paused ? "paused_human_takeover" : "logged_demo";

  if (!paused && process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_ID) {
    try {
      const resp = await fetch(
        `https://graph.facebook.com/v21.0/${process.env.WHATSAPP_PHONE_ID}/messages`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            messaging_product: "whatsapp",
            to: norm,
            type: "text",
            text: { body: opts.message },
          }),
        }
      );
      status = resp.ok ? "sent_meta_api" : "failed_meta_api";
    } catch {
      status = "failed_meta_api";
    }
  }

  await repo.insertWhatsappLog({
    id: newId(),
    hotelId: opts.hotelId,
    reservationId: opts.reservationId ?? null,
    phone: opts.phone,
    template: opts.template,
    message: opts.message,
    direction: "outbound",
    status,
    humanTakeover: opts.isHuman ? 1 : 0,
    createdAt: nowISO(),
  });

  return { status, paused };
}

export async function sendCheckInWelcome(
  hotel: Hotel,
  reservation: Reservation,
  guestName: string,
  phone: string,
  roomNumber: string,
  baseUrl = ""
) {
  const portal = `${baseUrl}${stayPortalPath(reservation.id)}`;
  const wifi = hotel.wifiSsid
    ? `Wi-Fi: ${hotel.wifiSsid} / Password: ${hotel.wifiPassword || "Ask front desk"}`
    : "Wi-Fi details available at front desk";
  const msg = [
    `Assalam-o-Alaikum ${guestName}! Welcome to ${hotel.name.replace(" (pilot)", "")}.`,
    `• Room: ${roomNumber}`,
    `• ${wifi}`,
    `• Check-out time: ${hotel.checkOutTime}`,
    `• Guest Portal (room service & live bill): ${portal}`,
  ].join("\n");

  return sendWhatsAppMessage({
    hotelId: hotel.id,
    reservationId: reservation.id,
    phone,
    template: "mehmaan_checkin_welcome",
    message: msg,
  });
}

export async function sendCheckoutSummary(
  hotel: Hotel,
  reservation: Reservation,
  guestName: string,
  phone: string,
  roomNumber: string,
  totalCharges: number,
  paid: number,
  balance: number,
  baseUrl = ""
) {
  const portal = `${baseUrl}${stayPortalPath(reservation.id)}`;
  const reviewLine = hotel.googleReviewUrl
    ? `We'd love your feedback: ${hotel.googleReviewUrl}`
    : "Thank you for staying with us!";
  const msg = [
    `Assalam-o-Alaikum ${guestName}, thank you for staying at ${hotel.name.replace(" (pilot)", "")} (Room ${roomNumber}).`,
    `• Final Bill: ${money(totalCharges)} | Paid: ${money(paid)} | Balance: ${balance > 0 ? money(balance) : "Settled"}`,
    `• Printable Bill / Receipt: ${portal}`,
    reviewLine,
  ].join("\n");

  return sendWhatsAppMessage({
    hotelId: hotel.id,
    reservationId: reservation.id,
    phone,
    template: "mehmaan_checkout_bill_review",
    message: msg,
  });
}

export async function sendSelfCheckInInvite(
  hotel: Hotel,
  reservation: Reservation,
  guestName: string,
  phone: string,
  roomNumber: string,
  baseUrl = ""
) {
  const portal = `${baseUrl}${stayPortalPath(reservation.id)}`;
  const msg = [
    `Assalam-o-Alaikum ${guestName}! Your room (${roomNumber}) at ${hotel.name.replace(" (pilot)", "")} is reserved (${reservation.checkIn} → ${reservation.checkOut}).`,
    `Complete your 30-second digital check-in (CNIC & arrival time) here: ${portal}`,
  ].join("\n");

  return sendWhatsAppMessage({
    hotelId: hotel.id,
    reservationId: reservation.id,
    phone,
    template: "mehmaan_self_checkin",
    message: msg,
  });
}
