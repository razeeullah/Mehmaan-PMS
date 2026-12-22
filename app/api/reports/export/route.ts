import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getHotelState } from "@/lib/data";
import { folioTotals } from "@/lib/core";

function esc(v: string | number) {
  const s = String(v ?? "");
  return `"${s.replace(/"/g, '""')}"`;
}

export async function GET() {
  const session = await getSession();
  if (!session || !["OWNER", "MANAGER", "ACCOUNTANT", "FRONT_DESK"].includes(session.role)) {
    return NextResponse.json({ error: "Not authorized." }, { status: 403 });
  }
  const { reservations } = await getHotelState(session.hotelId);
  const header = ["ReservationID", "Guest", "Phone", "Room", "RoomType", "CheckIn", "CheckOut", "Status", "Source", "ChargesPKR", "PaidPKR", "BalancePKR"];
  const lines = [header.join(",")];

  for (const r of reservations) {
    const { charges, paid, balance } = folioTotals(r);
    lines.push([
      esc(r.id),
      esc(r.guest.name),
      esc(r.guest.phone),
      esc(r.room.number),
      esc(r.room.roomType.name),
      esc(r.checkIn),
      esc(r.checkOut),
      esc(r.status),
      esc(r.source),
      Math.round(charges / 100),
      Math.round(paid / 100),
      Math.round(balance / 100),
    ].join(","));
  }

  return new NextResponse(lines.join("\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="mehmaan-pms-report-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
}
