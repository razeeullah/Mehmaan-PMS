import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { repo } from "@/lib/db";
import { audit } from "@/lib/data";
import { decryptIdNumber } from "@/lib/crypto";
import { buildZip, toCsv } from "@/lib/csv-zip";

export async function GET() {
  const session = await getSession();
  if (!session || session.role !== "OWNER") {
    return NextResponse.json({ error: "Only the Hotel Owner can export all hotel data." }, { status: 403 });
  }

  const [hotel, roomTypes, rooms, guests, reservations, charges, payments, tasks, auditLogs] = await Promise.all([
    repo.hotelById(session.hotelId),
    repo.roomTypes(session.hotelId),
    repo.rooms(session.hotelId),
    repo.guests(session.hotelId),
    repo.reservations(session.hotelId),
    repo.charges(session.hotelId),
    repo.payments(session.hotelId),
    repo.guestTasks(session.hotelId),
    repo.auditLogs(session.hotelId, 500),
  ]);
  if (!hotel) return NextResponse.json({ error: "Hotel not found." }, { status: 404 });

  const zipBuffer = buildZip([
    {
      name: "01_hotel_settings.csv",
      content: toCsv(
        ["HotelID", "Slug", "Name", "City", "Address", "Phone", "WhatsApp", "Currency", "CheckInTime", "CheckOutTime", "WiFiSSID", "BreakfastTime", "GoogleReviewUrl", "RegisterLicenseNo", "IDRetentionDays"],
        [[hotel.id, hotel.slug, hotel.name, hotel.city, hotel.address, hotel.phone, hotel.whatsapp, hotel.currency, hotel.checkInTime, hotel.checkOutTime, hotel.wifiSsid, hotel.breakfastTime, hotel.googleReviewUrl, hotel.registerLicenseNo, hotel.idRetentionDays]]
      ),
    },
    {
      name: "02_room_types_and_rates.csv",
      content: toCsv(
        ["RoomTypeID", "Name", "BaseRatePKR", "Capacity"],
        roomTypes.map((rt) => [rt.id, rt.name, Math.round(rt.baseRate / 100), rt.capacity])
      ),
    },
    {
      name: "03_rooms.csv",
      content: toCsv(
        ["RoomID", "Number", "RoomTypeID", "Floor", "Housekeeping", "Maintenance"],
        rooms.map((r) => [r.id, r.number, r.roomTypeId, r.floor, r.housekeeping, r.maintenance])
      ),
    },
    {
      name: "04_guests.csv",
      content: toCsv(
        ["GuestID", "Name", "Phone", "Email", "IDType", "IDNumber", "Nationality", "City", "VIP"],
        guests.map((g) => [g.id, g.name, g.phone, g.email, g.idType, decryptIdNumber(g.idNumber), g.nationality, g.city, g.vip])
      ),
    },
    {
      name: "05_reservations.csv",
      content: toCsv(
        ["ReservationID", "RoomID", "GuestID", "CheckIn", "CheckOut", "Guests", "Status", "Source", "RatePerNightPKR", "VehicleNumber", "Notes", "CreatedAt"],
        reservations.map((r) => [r.id, r.roomId, r.guestId, r.checkIn, r.checkOut, r.guests, r.status, r.source, Math.round(r.ratePerNight / 100), r.vehicleNumber, r.notes, r.createdAt])
      ),
    },
    {
      name: "06_folio_charges.csv",
      content: toCsv(
        ["ChargeID", "ReservationID", "Label", "AmountPKR", "CreatedAt"],
        charges.map((c) => [c.id, c.reservationId, c.label, Math.round(c.amount / 100), c.createdAt])
      ),
    },
    {
      name: "07_payments_and_refunds.csv",
      content: toCsv(
        ["PaymentID", "ReservationID", "Method", "AmountPKR", "CreatedAt"],
        payments.map((p) => [p.id, p.reservationId, p.method, Math.round(p.amount / 100), p.createdAt])
      ),
    },
    {
      name: "08_tasks_and_audit_log.csv",
      content: toCsv(
        ["Type", "ID", "When", "ActorOrRoom", "Detail", "Status"],
        [
          ...tasks.map((t) => ["TASK", t.id, t.createdAt, `Room ${t.roomNumber}`, `${t.category} ${t.details || ""}`.trim(), t.status]),
          ...auditLogs.map((a) => ["AUDIT", a.id, a.createdAt, a.actorName || "System", a.action, "logged"]),
        ]
      ),
    },
  ]);

  await audit(session.hotelId, session, "Full hotel data exported (ZIP archive)");

  return new NextResponse(Buffer.from(zipBuffer), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="mehmaan-full-export-${hotel.slug}-${new Date().toISOString().slice(0, 10)}.zip"`,
    },
  });
}
