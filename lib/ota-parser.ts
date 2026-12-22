import { toPaisa } from "./core";

export type ParsedOtaEmail = {
  source: string;
  action: "confirmation" | "modification" | "cancellation" | "manual";
  otaBookingId: string | null;
  guestName: string;
  phone: string;
  checkIn: string;
  checkOut: string;
  otaRoomName: string;
  guests: number;
  totalPaisa: number;
  commissionPaisa: number;
  parseError: string | null;
};

const MONTHS: Record<string, string> = {
  jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06",
  jul: "07", aug: "08", sep: "09", oct: "10", nov: "11", dec: "12",
};

function normalizeDate(raw: string): string {
  const s = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const dmySlash = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
  if (dmySlash) {
    return `${dmySlash[3]}-${dmySlash[2].padStart(2, "0")}-${dmySlash[1].padStart(2, "0")}`;
  }
  const dMonY = s.match(/^(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{4})$/);
  if (dMonY) {
    const m = MONTHS[dMonY[2].slice(0, 3).toLowerCase()];
    if (m) return `${dMonY[3]}-${m}-${dMonY[1].padStart(2, "0")}`;
  }
  return "";
}

function parseMoneyPaisa(raw: string): number {
  const cleaned = raw.replace(/,/g, "");
  const m = cleaned.match(/(\d+(?:\.\d{1,2})?)/);
  return m ? toPaisa(Number(m[1])) : 0;
}

export function parseOtaEmail(rawText: string, subject = ""): ParsedOtaEmail {
  const combined = `${subject}\n${rawText}`;
  const lower = combined.toLowerCase();

  let source = "OTA";
  if (/booking\.com/.test(lower)) source = "Booking.com";
  else if (/agoda/.test(lower)) source = "Agoda";

  let action: ParsedOtaEmail["action"] = "confirmation";
  if (/\bcancell?ed\b|\bcancellation\b/.test(lower)) action = "cancellation";
  else if (/\bmodifi(ed|cation)\b|\bupdated\b|\bchanged\b/.test(lower)) action = "modification";

  const idMatch = combined.match(/(?:Booking\s*ID|Booking\s*Number|Confirmation\s*(?:Number|No|#)|Reference)\s*[:#\-]\s*([A-Z0-9\-]{4,24})/i);
  const otaBookingId = idMatch ? idMatch[1].trim() : null;

  const guestMatch = combined.match(/(?:Guest\s*Name|Guest|Booker)\s*[:\-]\s*([A-Za-z .'-]{2,50})/i);
  const guestName = guestMatch ? guestMatch[1].trim() : "";

  const phoneMatch = combined.match(/(?:Phone|Tel|Mobile|WhatsApp)\s*[:\-]\s*([+\d\s\-()]{7,20})/i);
  const phone = phoneMatch ? phoneMatch[1].trim() : "";

  const inMatch = combined.match(/(?:Check-?in|Arrival)\s*[:\-]\s*([A-Za-z0-9\/\- ]{8,20})/i);
  const outMatch = combined.match(/(?:Check-?out|Departure)\s*[:\-]\s*([A-Za-z0-9\/\- ]{8,20})/i);
  const checkIn = inMatch ? normalizeDate(inMatch[1]) : "";
  const checkOut = outMatch ? normalizeDate(outMatch[1]) : "";

  const roomMatch = combined.match(/(?:Room\s*Type|Room)\s*[:\-]\s*([^\n\r]{2,50})/i);
  const otaRoomName = roomMatch ? roomMatch[1].trim() : "";

  const guestsMatch = combined.match(/(?:Guests|Adults|Occupancy)\s*[:\-]\s*(\d{1,2})/i);
  const guests = guestsMatch ? Math.max(1, Number(guestsMatch[1])) : 2;

  const totalMatch = combined.match(/(?:Total\s*(?:Price|Amount)?|Amount|Price)\s*[:\-]\s*([^\n\r]{1,30})/i);
  const totalPaisa = totalMatch ? parseMoneyPaisa(totalMatch[1]) : 0;

  const commMatch = combined.match(/(?:Commission)\s*[:\-]\s*([^\n\r]{1,30})/i);
  const commissionPaisa = commMatch ? parseMoneyPaisa(commMatch[1]) : 0;

  const missing: string[] = [];
  if (!otaBookingId) missing.push("booking ID");
  if (!guestName) missing.push("guest name");
  if (action !== "cancellation") {
    if (!checkIn || !checkOut || checkOut <= checkIn) missing.push("valid check-in/out dates");
  }

  if (missing.length > 0) {
    return {
      source,
      action: "manual",
      otaBookingId,
      guestName: guestName || "Unknown Guest",
      phone,
      checkIn,
      checkOut,
      otaRoomName,
      guests,
      totalPaisa,
      commissionPaisa,
      parseError: `Needs manual entry — missing/invalid: ${missing.join(", ")}.`,
    };
  }

  return {
    source,
    action,
    otaBookingId,
    guestName,
    phone,
    checkIn,
    checkOut,
    otaRoomName,
    guests,
    totalPaisa,
    commissionPaisa,
    parseError: null,
  };
}
