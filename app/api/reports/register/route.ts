import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { audit } from "@/lib/data";
import { repo } from "@/lib/db";
import { decryptIdNumber } from "@/lib/crypto";
import { todayISO } from "@/lib/core";

function esc(v: string | number | null | undefined) {
  return `"${String(v ?? "").replace(/"/g, '""')}"`;
}

export async function GET(req: Request) {
  const session = await getSession();
  if (!session || session.role === "HOUSEKEEPING") {
    return NextResponse.json({ error: "Not authorized." }, { status: 403 });
  }
  const { searchParams } = new URL(req.url);
  const from = searchParams.get("from") || todayISO().slice(0, 8) + "01";
  const to = searchParams.get("to") || todayISO();
  const output = searchParams.get("output") || "csv";
  const format = searchParams.get("format") || "standard";

  const [hotel, reservations, rooms, guests] = await Promise.all([
    repo.hotelById(session.hotelId),
    repo.reservations(session.hotelId),
    repo.rooms(session.hotelId),
    repo.guests(session.hotelId),
  ]);
  const roomMap = new Map(rooms.map((r) => [r.id, r]));
  const guestMap = new Map(guests.map((g) => [g.id, g]));

  const rows = reservations
    .filter((r) => r.status !== "cancelled" && r.checkIn <= to && r.checkOut >= from)
    .map((r, idx) => {
      const g = guestMap.get(r.guestId);
      const rm = roomMap.get(r.roomId);
      return {
        sr: idx + 1,
        name: g?.name || "",
        idType: g?.idType || "CNIC",
        idNumber: decryptIdNumber(g?.idNumber) || "Not provided",
        phone: g?.phone || "",
        room: rm?.number || "",
        checkIn: r.checkIn,
        checkOut: r.checkOut,
        guests: r.guests,
        status: r.status,
      };
    });

  await audit(session.hotelId, session, `Guest register exported (${from} to ${to}, ${output.toUpperCase()})`);

  if (output === "print") {
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>Guest Register - ${hotel?.name}</title>
<style>body{font-family:system-ui,sans-serif;padding:24px;color:#111}h1{margin:0 0 4px;font-size:20px}p{margin:0 0 16px;color:#555;font-size:13px}
table{width:100%;border-collapse:collapse;font-size:12.5px}th,td{border:1px solid #ccc;padding:7px 8px;text-align:left}th{background:#f2f4f2}
@media print{button{display:none}}</style></head><body>
<button onclick="window.print()" style="margin-bottom:12px;padding:8px 14px">Print / Save as PDF</button>
<h1>${hotel?.name} — ${format === "police" ? "Police Form / Guest Register" : "Guest Register"}</h1>
<p>${hotel?.address} · Period: ${from} to ${to} · Total entries: ${rows.length}</p>
<table><thead><tr><th>#</th><th>Guest Name</th><th>ID Type</th><th>CNIC / Passport</th><th>Phone</th><th>Room</th><th>Check-In</th><th>Check-Out</th>${format === "police" ? "<th>Guests</th><th>Status</th>" : ""}</tr></thead>
<tbody>${rows.map((r) => `<tr><td>${r.sr}</td><td>${r.name}</td><td>${r.idType}</td><td>${r.idNumber}</td><td>${r.phone}</td><td>${r.room}</td><td>${r.checkIn}</td><td>${r.checkOut}</td>${format === "police" ? `<td>${r.guests}</td><td>${r.status}</td>` : ""}</tr>`).join("")}</tbody></table></body></html>`;
    return new NextResponse(html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
  }

  const header = format === "police"
    ? ["Sr", "GuestName", "IDType", "CNIC_Passport", "Phone", "Room", "CheckIn", "CheckOut", "Guests", "Status"]
    : ["Sr", "GuestName", "IDType", "CNIC_Passport", "Phone", "Room", "CheckIn", "CheckOut"];
  const lines = [header.join(",")];
  for (const r of rows) {
    const base = [r.sr, esc(r.name), esc(r.idType), esc(r.idNumber), esc(r.phone), esc(r.room), esc(r.checkIn), esc(r.checkOut)];
    if (format === "police") base.push(r.guests, esc(r.status));
    lines.push(base.join(","));
  }

  return new NextResponse("\uFEFF" + lines.join("\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="guest-register-${from}-to-${to}.csv"`,
    },
  });
}
