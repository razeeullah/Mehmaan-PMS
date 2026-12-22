import { NextResponse } from "next/server";
import { newId, repo } from "@/lib/db";
import { audit } from "@/lib/data";
import { folioTotals, money, toPaisa } from "@/lib/core";
import { apiError, authenticateApiKey, dispatchHotelWebhook } from "@/lib/open-api";

export async function GET(req: Request) {
  const auth = await authenticateApiKey(req, "read");
  if (!auth.ok) return auth.response;

  const { searchParams } = new URL(req.url);
  const reservationId = searchParams.get("reservationId") || "";
  if (!reservationId) {
    return apiError(400, "missing_reservation_id", "Provide ?reservationId=...");
  }

  const res = await repo.reservationById(auth.key.hotelId, reservationId);
  if (!res) return apiError(404, "not_found", "Reservation not found.");

  const [allCharges, allPayments] = await Promise.all([
    repo.charges(auth.key.hotelId),
    repo.payments(auth.key.hotelId),
  ]);
  const charges = allCharges.filter((c) => c.reservationId === reservationId);
  const payments = allPayments.filter((p) => p.reservationId === reservationId);
  const totals = folioTotals({ ...res, charges, payments });

  return NextResponse.json({
    reservationId,
    totals,
    charges,
    payments,
  });
}

export async function POST(req: Request) {
  const auth = await authenticateApiKey(req, "payments:write");
  if (!auth.ok) return auth.response;

  const body = await req.json().catch(() => ({}));
  const reservationId = String(body.reservationId || "");
  const amountPaisa = toPaisa(Number(body.amountRs));
  if (!reservationId || !amountPaisa || amountPaisa <= 0) {
    return apiError(400, "invalid_payload", "reservationId and positive amountRs are required.");
  }

  const res = await repo.reservationById(auth.key.hotelId, reservationId);
  if (!res) return apiError(404, "not_found", "Reservation not found.");

  if (body.kind === "charge") {
    const label = String(body.label || "API Charge").trim();
    await repo.insertCharge({
      id: newId(),
      hotelId: auth.key.hotelId,
      reservationId,
      label,
      amount: amountPaisa,
      createdById: auth.key.id,
    });
    await audit(auth.key.hotelId, { name: `API:${auth.key.keyPrefix}` }, `API charge ${money(amountPaisa)} (${label})`);
    await dispatchHotelWebhook(auth.key.hotelId, "folio.balance_changed", { reservationId, kind: "charge", amountPaisa });
    return NextResponse.json({ ok: true }, { status: 201 });
  }

  const method = String(body.method || "Cash").trim();
  await repo.insertPayment({
    id: newId(),
    hotelId: auth.key.hotelId,
    reservationId,
    method,
    amount: amountPaisa,
    createdById: auth.key.id,
  });
  await audit(auth.key.hotelId, { name: `API:${auth.key.keyPrefix}` }, `API payment ${money(amountPaisa)} (${method})`);
  await dispatchHotelWebhook(auth.key.hotelId, "payment.recorded", { reservationId, method, amountPaisa });
  await dispatchHotelWebhook(auth.key.hotelId, "folio.balance_changed", { reservationId, kind: "payment", amountPaisa });
  return NextResponse.json({ ok: true }, { status: 201 });
}
