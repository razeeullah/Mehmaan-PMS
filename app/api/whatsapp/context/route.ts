import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { repo } from "@/lib/db";
import { signStayToken } from "@/lib/crypto";
import {
  buildReservationVars,
  parseHotelTemplates,
  validateAndNormalizePkPhone,
} from "@/lib/whatsapp-templates";

export async function GET(req: Request) {
  const session = await getSession();
  if (!session || !["OWNER", "MANAGER", "FRONT_DESK"].includes(session.role)) {
    return NextResponse.json({ error: "Not authorized." }, { status: 403 });
  }
  const { searchParams, origin } = new URL(req.url);
  const reservationId = searchParams.get("reservationId");
  const guestId = searchParams.get("guestId");

  const hotel = await repo.hotelById(session.hotelId);
  if (!hotel) return NextResponse.json({ error: "Hotel not found." }, { status: 404 });

  const templates = parseHotelTemplates(hotel.whatsappTemplates);

  let res = reservationId ? await repo.reservationById(session.hotelId, reservationId) : undefined;
  if (!res && guestId) {
    const allRes = await repo.reservations(session.hotelId);
    res = allRes.filter((r) => r.guestId === guestId && r.status !== "cancelled").pop();
  }

  if (res) {
    const [guest, room, allCharges, allPayments] = await Promise.all([
      repo.guestById(res.guestId),
      repo.roomById(session.hotelId, res.roomId),
      repo.charges(session.hotelId),
      repo.payments(session.hotelId),
    ]);
    const roomType = room ? await repo.roomTypeById(session.hotelId, room.roomTypeId) : undefined;
    if (!guest || !room || !roomType) {
      return NextResponse.json({ error: "Reservation details incomplete." }, { status: 404 });
    }
    const charges = allCharges.filter((c) => c.reservationId === res!.id);
    const payments = allPayments.filter((p) => p.reservationId === res!.id);
    const portalUrl = `${origin}/stay/${res.id}?t=${signStayToken(res.id)}`;
    const vars = buildReservationVars(
      hotel,
      { ...res, guest, room: { ...room, roomType }, charges, payments },
      portalUrl
    );
    return NextResponse.json({
      ok: true,
      reservationId: res.id,
      guestName: guest.name,
      phone: guest.phone,
      phoneCheck: validateAndNormalizePkPhone(guest.phone),
      templates,
      vars,
    });
  }

  if (guestId) {
    const guest = await repo.guestById(guestId);
    if (!guest || guest.hotelId !== session.hotelId) {
      return NextResponse.json({ error: "Guest not found." }, { status: 404 });
    }
    const vars: Record<string, string> = {
      guestName: guest.name,
      hotelName: hotel.name.replace(" (pilot)", ""),
      roomType: "",
      roomNumber: "",
      checkIn: "",
      checkOut: "",
      total: "",
      paid: "",
      balance: "",
      roomCharges: "",
      extras: "",
      paymentsByMethod: "",
      hotelWhatsapp: hotel.whatsapp || hotel.phone,
      wifiSsid: hotel.wifiSsid || "",
      wifiPassword: hotel.wifiPassword || "",
      breakfastTime: hotel.breakfastTime || "",
      reviewUrl: hotel.googleReviewUrl || "",
      paymentDetails: hotel.paymentAccountDetails || "",
      portalUrl: "",
    };
    return NextResponse.json({
      ok: true,
      reservationId: null,
      guestName: guest.name,
      phone: guest.phone,
      phoneCheck: validateAndNormalizePkPhone(guest.phone),
      templates,
      vars,
    });
  }

  return NextResponse.json({ error: "Provide reservationId or guestId." }, { status: 400 });
}
