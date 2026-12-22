import { folioTotals, money } from "./core";

export type TemplateKey =
  | "confirmation"
  | "welcome"
  | "checkout_bill"
  | "review_request"
  | "payment_reminder";

export type TemplateMap = Record<TemplateKey, string>;

export const TEMPLATE_META: { key: TemplateKey; label: string; variables: string[] }[] = [
  {
    key: "confirmation",
    label: "Booking Confirmation",
    variables: ["guestName", "hotelName", "roomType", "checkIn", "checkOut", "total", "paid", "balance", "hotelWhatsapp"],
  },
  {
    key: "welcome",
    label: "Check-in Welcome",
    variables: ["guestName", "hotelName", "roomNumber", "wifiSsid", "wifiPassword", "breakfastTime", "hotelWhatsapp", "portalUrl"],
  },
  {
    key: "checkout_bill",
    label: "Checkout Bill",
    variables: ["guestName", "hotelName", "roomNumber", "roomCharges", "extras", "paymentsByMethod", "balance", "portalUrl"],
  },
  {
    key: "review_request",
    label: "Google Review Request",
    variables: ["guestName", "hotelName", "reviewUrl"],
  },
  {
    key: "payment_reminder",
    label: "Payment Reminder",
    variables: ["guestName", "hotelName", "total", "paid", "balance", "paymentDetails", "hotelWhatsapp"],
  },
];

export const DEFAULT_TEMPLATES_EN: TemplateMap = {
  confirmation: [
    "Assalam-o-Alaikum {{guestName}}, your booking at {{hotelName}} is confirmed.",
    "Room Type: {{roomType}}",
    "Dates: {{checkIn}} to {{checkOut}}",
    "Total: {{total}} | Advance Paid: {{paid}} | Balance: {{balance}}",
    "Questions? WhatsApp us: {{hotelWhatsapp}}",
  ].join("\n"),

  welcome: [
    "Assalam-o-Alaikum {{guestName}}, welcome to {{hotelName}}!",
    "Your Room: {{roomNumber}}",
    "Wi-Fi: {{wifiSsid}}",
    "Wi-Fi Password: {{wifiPassword}}",
    "Breakfast: {{breakfastTime}}",
    "Guest Portal (bill & requests): {{portalUrl}}",
    "Front Desk WhatsApp: {{hotelWhatsapp}}",
  ].join("\n"),

  checkout_bill: [
    "Assalam-o-Alaikum {{guestName}}, thank you for staying at {{hotelName}} (Room {{roomNumber}}).",
    "Room Charges: {{roomCharges}}",
    "Extras: {{extras}}",
    "Payments: {{paymentsByMethod}}",
    "Balance Due: {{balance}}",
    "View / Print Bill: {{portalUrl}}",
  ].join("\n"),

  review_request: [
    "Assalam-o-Alaikum {{guestName}}, thank you for staying at {{hotelName}}!",
    "If you enjoyed your stay, please share a quick review on Google:",
    "{{reviewUrl}}",
  ].join("\n"),

  payment_reminder: [
    "Assalam-o-Alaikum {{guestName}}, friendly reminder regarding your stay at {{hotelName}}.",
    "Total: {{total}} | Paid: {{paid}} | Pending Balance: {{balance}}",
    "Payment Accounts: {{paymentDetails}}",
    "Please share screenshot on WhatsApp: {{hotelWhatsapp}}",
  ].join("\n"),
};

export const DEFAULT_TEMPLATES_ROMAN_UR: TemplateMap = {
  confirmation: [
    "Assalam-o-Alaikum {{guestName}}, {{hotelName}} mein aapki booking confirm ho gayi hai.",
    "Room Type: {{roomType}}",
    "Dates: {{checkIn}} se {{checkOut}}",
    "Total: {{total}} | Advance: {{paid}} | Baqaya: {{balance}}",
    "Kisi bhi madad ke liye WhatsApp karein: {{hotelWhatsapp}}",
  ].join("\n"),

  welcome: [
    "Assalam-o-Alaikum {{guestName}}, {{hotelName}} mein khush amdeed!",
    "Aapka Room: {{roomNumber}}",
    "Wi-Fi: {{wifiSsid}}",
    "Wi-Fi Password: {{wifiPassword}}",
    "Nashta (Breakfast): {{breakfastTime}}",
    "Guest Portal (bill aur requests): {{portalUrl}}",
    "Reception WhatsApp: {{hotelWhatsapp}}",
  ].join("\n"),

  checkout_bill: [
    "Assalam-o-Alaikum {{guestName}}, {{hotelName}} (Room {{roomNumber}}) mein qayam ka shukriya.",
    "Room Charges: {{roomCharges}}",
    "Extras: {{extras}}",
    "Payments: {{paymentsByMethod}}",
    "Baqaya Balance: {{balance}}",
    "Bill dekhein / print karein: {{portalUrl}}",
  ].join("\n"),

  review_request: [
    "Assalam-o-Alaikum {{guestName}}, {{hotelName}} mein qayam ka shukriya!",
    "Agar aapko hamari service pasand aayi toh baraye mehrbani Google par review dein:",
    "{{reviewUrl}}",
  ].join("\n"),

  payment_reminder: [
    "Assalam-o-Alaikum {{guestName}}, {{hotelName}} ki taraf se baqaya payment ki yaad-dihani.",
    "Total: {{total}} | Wasool: {{paid}} | Baqaya: {{balance}}",
    "Payment Accounts: {{paymentDetails}}",
    "Payment ke baad screenshot bhej dein: {{hotelWhatsapp}}",
  ].join("\n"),
};

export function parseHotelTemplates(rawJson: string | null | undefined): TemplateMap {
  if (!rawJson) return { ...DEFAULT_TEMPLATES_EN };
  try {
    const parsed = JSON.parse(rawJson) as Partial<TemplateMap>;
    return {
      confirmation: parsed.confirmation || DEFAULT_TEMPLATES_EN.confirmation,
      welcome: parsed.welcome || DEFAULT_TEMPLATES_EN.welcome,
      checkout_bill: parsed.checkout_bill || DEFAULT_TEMPLATES_EN.checkout_bill,
      review_request: parsed.review_request || DEFAULT_TEMPLATES_EN.review_request,
      payment_reminder: parsed.payment_reminder || DEFAULT_TEMPLATES_EN.payment_reminder,
    };
  } catch {
    return { ...DEFAULT_TEMPLATES_EN };
  }
}

export function validateAndNormalizePkPhone(phone: string | null | undefined): {
  valid: boolean;
  normalized: string;
  error?: string;
} {
  const raw = (phone || "").trim();
  if (!raw) return { valid: false, normalized: "", error: "Guest phone number is missing." };
  let digits = raw.replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.startsWith("03") && digits.length === 11) {
    digits = "92" + digits.slice(1);
  } else if (digits.startsWith("3") && digits.length === 10) {
    digits = "92" + digits;
  } else if (digits.startsWith("0") && digits.length >= 10 && digits.length <= 11) {
    digits = "92" + digits.slice(1);
  }
  if (digits.length < 10 || digits.length > 15) {
    return {
      valid: false,
      normalized: "",
      error: `Invalid phone number "${raw}". Expected e.g. 0300-1234567 or +923001234567.`,
    };
  }
  return { valid: true, normalized: digits };
}

export function renderWhatsAppTemplate(
  templateBody: string,
  vars: Record<string, string | null | undefined>
): string {
  const lines = templateBody.split("\n");
  const out: string[] = [];

  for (const line of lines) {
    const placeholders = [...line.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]);
    // If any variable on this line is missing/empty, omit the entire line cleanly
    const hasMissing = placeholders.some((key) => !(vars[key] ?? "").trim());
    if (hasMissing) continue;

    const rendered = line.replace(/\{\{(\w+)\}\}/g, (_m, key) => (vars[key] ?? "").trim());
    out.push(rendered);
  }

  return out.join("\n").replace(/\n{3,}/g, "\n\n").trim();
}

export function buildReservationVars(
  hotel: {
    name: string;
    whatsapp?: string | null;
    phone: string;
    wifiSsid?: string | null;
    wifiPassword?: string | null;
    breakfastTime?: string | null;
    googleReviewUrl?: string | null;
    paymentAccountDetails?: string | null;
  },
  reservation: {
    id: string;
    checkIn: string;
    checkOut: string;
    guest: { name: string };
    room: { number: string; roomType: { name: string } };
    charges: { label: string; amount: number }[];
    payments: { method: string; amount: number }[];
  },
  portalUrl: string
): Record<string, string> {
  const { charges, paid, balance } = folioTotals(reservation as never);
  const roomChargesSum = reservation.charges
    .filter((c) => /^Room /i.test(c.label))
    .reduce((s, c) => s + c.amount, 0);
  const extrasSum = charges - roomChargesSum;

  const byMethod: Record<string, number> = {};
  for (const p of reservation.payments) {
    byMethod[p.method] = (byMethod[p.method] || 0) + p.amount;
  }
  const paymentsStr = Object.entries(byMethod)
    .map(([m, amt]) => `${m} ${money(amt)}`)
    .join(", ");

  return {
    guestName: reservation.guest.name,
    hotelName: hotel.name.replace(" (pilot)", ""),
    roomType: reservation.room.roomType.name,
    roomNumber: reservation.room.number,
    checkIn: reservation.checkIn,
    checkOut: reservation.checkOut,
    total: money(charges),
    paid: money(paid),
    balance: balance > 0 ? money(balance) : "Settled (Rs 0)",
    roomCharges: money(roomChargesSum),
    extras: extrasSum !== 0 ? money(extrasSum) : "Rs 0",
    paymentsByMethod: paymentsStr || "None yet",
    hotelWhatsapp: hotel.whatsapp || hotel.phone,
    wifiSsid: hotel.wifiSsid || "",
    wifiPassword: hotel.wifiPassword || "",
    breakfastTime: hotel.breakfastTime || "",
    reviewUrl: hotel.googleReviewUrl || "",
    paymentDetails: hotel.paymentAccountDetails || "",
    portalUrl,
  };
}
