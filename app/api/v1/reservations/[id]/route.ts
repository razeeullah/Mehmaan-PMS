import { NextResponse } from "next/server";
import { repo } from "@/lib/db";
import { audit } from "@/lib/data";
import { apiError, authenticateApiKey, dispatchHotelWebhook } from "@/lib/open-api";

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await authenticateApiKey(req, "reservations:write");
  if (!auth.ok) return auth.response;

  const { id } = await params;
  const res = await repo.reservationById(auth.key.hotelId, id);
  if (!res) return apiError(404, "not_found", "Reservation not found.");

  const body = await req.json().catch(() => ({}));
  if (body.notes !== undefined) {
    await repo.setReservationNotes(id, String(body.notes));
  }
  if (body.action === "checkin" && res.status === "confirmed") {
    await repo.setReservationStatus(id, "checked_in");
    await repo.setReservationCheckTimes(id, "checkInAt", new Date().toISOString());
    await audit(auth.key.hotelId, { name: `API:${auth.key.keyPrefix}` }, `API check-in ${id.slice(0, 8)}`);
    await dispatchHotelWebhook(auth.key.hotelId, "reservation.checkin", { reservationId: id });
  } else if (body.action === "checkout" && res.status === "checked_in") {
    await repo.setReservationStatus(id, "checked_out");
    await repo.setReservationCheckTimes(id, "checkOutAt", new Date().toISOString());
    await repo.setHousekeeping(res.roomId, "dirty", new Date().toISOString());
    await audit(auth.key.hotelId, { name: `API:${auth.key.keyPrefix}` }, `API check-out ${id.slice(0, 8)}`);
    await dispatchHotelWebhook(auth.key.hotelId, "reservation.checkout", { reservationId: id });
  } else if (body.action === "cancel" && res.status === "confirmed") {
    await repo.setReservationStatus(id, "cancelled");
    await audit(auth.key.hotelId, { name: `API:${auth.key.keyPrefix}` }, `API cancel ${id.slice(0, 8)}`);
    await dispatchHotelWebhook(auth.key.hotelId, "reservation.cancelled", { reservationId: id });
  } else if (body.action) {
    return apiError(400, "invalid_transition", "Action not valid for current reservation status.");
  }

  return NextResponse.json({ ok: true, id });
}
