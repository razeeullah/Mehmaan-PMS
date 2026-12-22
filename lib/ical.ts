function toIcalDate(iso: string): string {
  return iso.replace(/-/g, "");
}

function fromIcalDate(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length >= 8) {
    return `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6, 8)}`;
  }
  return "";
}

export function buildIcalFeed(
  hotelName: string,
  roomTypeName: string,
  events: { uid: string; checkIn: string; checkOut: string; summary: string }[]
): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:-//Mehmaan PMS//${hotelName}//EN`,
    "CALSCALE:GREGORIAN",
    `X-WR-CALNAME:${hotelName} - ${roomTypeName}`,
  ];
  for (const ev of events) {
    lines.push(
      "BEGIN:VEVENT",
      `UID:${ev.uid}@mehmaan-pms`,
      `DTSTART;VALUE=DATE:${toIcalDate(ev.checkIn)}`,
      `DTEND;VALUE=DATE:${toIcalDate(ev.checkOut)}`,
      `SUMMARY:${ev.summary.replace(/[\r\n]/g, " ")}`,
      "END:VEVENT"
    );
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}

export function parseIcalFeed(icsText: string): { uid: string; checkIn: string; checkOut: string; summary: string }[] {
  const blocks = icsText.split(/BEGIN:VEVENT/i).slice(1);
  const events: { uid: string; checkIn: string; checkOut: string; summary: string }[] = [];

  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i].split(/END:VEVENT/i)[0] || "";
    const uid = block.match(/UID:([^\r\n]+)/i)?.[1]?.trim() || `ical-${i}`;
    const dtStart = block.match(/DTSTART[^:]*:([^\r\n]+)/i)?.[1]?.trim() || "";
    const dtEnd = block.match(/DTEND[^:]*:([^\r\n]+)/i)?.[1]?.trim() || "";
    const summary = block.match(/SUMMARY:([^\r\n]+)/i)?.[1]?.trim() || "Channel Block";
    const checkIn = fromIcalDate(dtStart);
    const checkOut = fromIcalDate(dtEnd);
    if (checkIn && checkOut && checkOut > checkIn) {
      events.push({ uid, checkIn, checkOut, summary });
    }
  }
  return events;
}
