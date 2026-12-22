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
  if (!session || !["OWNER", "MANAGER", "FRONT_DESK"].includes(session.role)) {
    return NextResponse.json({ error: "Not authorized to export Guest Register." }, { status: 403 });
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
        idNumber: decryptIdNumber(g?.idNumber) || "Missing",
        nationality: g?.nationality || "Pakistani",
        phone: g?.phone || "",
        city: g?.city || "",
        room: rm?.number || "",
        checkIn: r.checkIn,
        checkOut: r.checkOut,
        vehicle: r.vehicleNumber || "",
      };
    });

  await audit(session.hotelId, session, `Guest Register exported (${from} to ${to}, ${output.toUpperCase()})`);

  if (output === "print") {
    const licenseLine = hotel?.registerLicenseNo ? ` · Reg/Licence: ${hotel.registerLicenseNo}` : "";
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>Guest Register - ${hotel?.name}</title>
<style>
  @page { margin: 14mm; @bottom-right { content: "Page " counter(page) " of " counter(pages); font-size: 11px; color: #555; } }
  body{font-family:system-ui,-apple-system,sans-serif;padding:24px;color:#111}
  h1{margin:0 0 4px;font-size:20px}
  p{margin:0 0 14px;color:#555;font-size:13px}
  table{width:100%;border-collapse:collapse;font-size:12px}
  th,td{border:1px solid #ccc;padding:6px 7px;text-align:left}
  th{background:#f2f4f2}
  @media print{button{display:none}}
</style></head><body>
<button onclick="window.print()" style="margin-bottom:12px;padding:8px 14px">Print / Save as PDF</button>
<h1>${hotel?.name} — Guest Register${format === "detailed" ? " (Detailed)" : ""}</h1>
<p>${hotel?.address}${licenseLine} · Date range: ${from} to ${to} · Total entries: ${rows.length}</p>
<table>
  <thead>
    <tr><th>S.No</th><th>Guest Name</th><th>CNIC / Passport</th><th>Nationality</th><th>Phone</th><th>City / Address</th><th>Room</th><th>Check-In</th><th>Check-Out</th><th>Vehicle</th></tr>
  </thead>
  <tbody>
    ${rows.map((r) => `<tr><td>${r.sr}</td><td>${r.name}</td><td>${r.idNumber}</td><td>${r.nationality}</td><td>${r.phone}</td><td>${r.city || "—"}</td><td>${r.room}</td><td>${r.checkIn}</td><td>${r.checkOut}</td><td>${r.vehicle || "—"}</td></tr>`).join("")}
  </tbody>
</table>
</body></html>`;
    return new NextResponse(html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
  }

  const header = ["S.No", "Guest Name", "CNIC / Passport", "Nationality", "Phone", "City / Address", "Room", "Check-In", "Check-Out", "Vehicle"];
  const lines = [header.join(",")];
  for (const r of rows) {
    lines.push([
      r.sr,
      esc(r.name),
      esc(r.idNumber),
      esc(r.nationality),
      esc(r.phone),
      esc(r.city),
      esc(r.room),
      esc(r.checkIn),
      esc(r.checkOut),
      esc(r.vehicle),
    ].join(","));
  }

  return new NextResponse("\uFEFF" + lines.join("\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="guest-register-${from}-to-${to}.csv"`,
    },
  });
}
