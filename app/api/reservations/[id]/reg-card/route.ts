import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { repo } from "@/lib/db";
import { folioTotals, money, nightsBetween } from "@/lib/core";
import { maskIdNumber } from "@/lib/crypto";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session || !["OWNER", "MANAGER", "FRONT_DESK"].includes(session.role)) {
    return NextResponse.json({ error: "Not authorized." }, { status: 403 });
  }
  const { id } = await params;
  const res = await repo.reservationById(session.hotelId, id);
  if (!res) return NextResponse.json({ error: "Reservation not found." }, { status: 404 });

  const [hotel, guest, room, allCharges, allPayments] = await Promise.all([
    repo.hotelById(session.hotelId),
    repo.guestById(res.guestId),
    repo.roomById(session.hotelId, res.roomId),
    repo.charges(session.hotelId),
    repo.payments(session.hotelId),
  ]);
  const rt = room ? await repo.roomTypeById(session.hotelId, room.roomTypeId) : undefined;
  if (!hotel || !guest || !room || !rt) {
    return NextResponse.json({ error: "Record incomplete." }, { status: 404 });
  }

  const charges = allCharges.filter((c) => c.reservationId === res.id);
  const payments = allPayments.filter((p) => p.reservationId === res.id);
  const { charges: total, paid, balance } = folioTotals({ ...res, charges, payments });
  const nights = nightsBetween(res.checkIn, res.checkOut);
  const maskedId = maskIdNumber(guest.idNumber) || "Not provided";
  const license = hotel.registerLicenseNo ? ` · Reg/Licence: ${hotel.registerLicenseNo}` : "";

  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Registration Card - ${guest.name}</title>
<style>
  body{font-family:system-ui,-apple-system,sans-serif;max-width:720px;margin:24px auto;padding:20px;color:#111}
  .box{border:1px solid #bbb;border-radius:10px;padding:20px}
  h1{margin:0 0 4px;font-size:20px}
  .sub{margin:0 0 16px;color:#555;font-size:13px}
  table{width:100%;border-collapse:collapse;font-size:13.5px;margin-bottom:16px}
  td{padding:8px;border:1px solid #ddd;width:50%}
  .sig{display:grid;grid-template-columns:1fr 1fr;gap:24px;margin-top:32px;font-size:13px}
  .line{border-top:1px solid #333;padding-top:6px;margin-top:36px}
  @media print{button{display:none}}
</style></head><body>
<button onclick="window.print()" style="margin-bottom:12px;padding:8px 14px">Print Registration Card</button>
<div class="box">
  <h1>${hotel.name} — Guest Registration Card</h1>
  <p class="sub">${hotel.address} · Phone: ${hotel.phone}${license}</p>
  <table>
    <tr><td><strong>Guest Name:</strong> ${guest.name}</td><td><strong>Phone / WhatsApp:</strong> ${guest.phone}</td></tr>
    <tr><td><strong>${guest.idType || "CNIC/Passport"}:</strong> ${maskedId}</td><td><strong>Nationality:</strong> ${guest.nationality || "Pakistani"}</td></tr>
    <tr><td><strong>City / Address:</strong> ${guest.city || "—"}</td><td><strong>Vehicle No.:</strong> ${res.vehicleNumber || "—"}</td></tr>
    <tr><td><strong>Room:</strong> ${room.number} (${rt.name})</td><td><strong>Guests / Companions:</strong> ${res.guests}</td></tr>
    <tr><td><strong>Check-In:</strong> ${res.checkIn} (${res.checkInAt ? res.checkInAt.slice(11, 16) : hotel.checkInTime})</td><td><strong>Check-Out:</strong> ${res.checkOut} (${hotel.checkOutTime})</td></tr>
    <tr><td><strong>Rate / Night:</strong> ${money(res.ratePerNight)} (${nights} nt)</td><td><strong>Total / Advance / Due:</strong> ${money(total)} / ${money(paid)} / ${balance > 0 ? money(balance) : "Settled"}</td></tr>
  </table>
  <p style="font-size:12px;color:#555;margin:0">
    ID data is captured for guest-register purposes and stored encrypted under the hotel&apos;s retention policy (${hotel.idRetentionDays ?? 90} days).
  </p>
  <div class="sig">
    <div class="line">Guest Signature</div>
    <div class="line">Front Desk Signature</div>
  </div>
</div>
</body></html>`;

  return new NextResponse(html, { headers: { "Content-Type": "text/html; charset=utf-8" } });
}
