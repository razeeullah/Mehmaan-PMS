import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getHotelState } from "@/lib/data";
import { repo } from "@/lib/db";
import { folioTotals, todayISO } from "@/lib/core";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Not authorized." }, { status: 401 });

  const [{ hotel, roomTypes, rooms, reservations }, conflicts] = await Promise.all([
    getHotelState(session.hotelId),
    session.role !== "HOUSEKEEPING" ? repo.syncConflicts(session.hotelId) : Promise.resolve([]),
  ]);

  const t = todayISO();
  const isHk = session.role === "HOUSEKEEPING";
  const activeRes = reservations
    .filter((r) => ["confirmed", "checked_in"].includes(r.status) || r.checkOut === t)
    .map((r) => ({
      id: r.id,
      roomId: r.roomId,
      checkIn: r.checkIn,
      checkOut: r.checkOut,
      status: r.status,
      guestName: isHk ? "" : r.guest.name,
      phone: isHk ? "" : r.guest.phone,
      balancePaisa: isHk ? 0 : folioTotals(r as never).balance,
    }));

  return NextResponse.json({
    syncedAt: new Date().toISOString(),
    hotelId: session.hotelId,
    hotelName: hotel.name,
    userId: session.userId,
    userName: session.name,
    role: session.role,
    roomTypes: roomTypes.map((rt) => ({ id: rt.id, name: rt.name, baseRate: rt.baseRate })),
    rooms: rooms.map((r) => ({
      id: r.id,
      number: r.number,
      roomTypeId: r.roomTypeId,
      housekeeping: r.housekeeping,
      maintenance: r.maintenance,
    })),
    reservations: activeRes,
    conflicts,
  });
}
