import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { audit, getHotelState } from "@/lib/data";
import { newId, repo } from "@/lib/db";
import { addDays, money, toPaisa } from "@/lib/core";
import {
  computeNightAuditPreview,
  parseNightAuditConfig,
  roomPostingIdempotencyKey,
  taxPostingIdempotencyKey,
} from "@/lib/night-audit";

export async function POST(req: Request) {
  const session = await getSession();
  if (!session || session.role === "HOUSEKEEPING") {
    return NextResponse.json({ error: "Not authorized to close Night Audit." }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const state = await getHotelState(session.hotelId);
  if (!state.hotel) {
    return NextResponse.json({ error: "Hotel not found." }, { status: 404 });
  }

  const cfg = parseNightAuditConfig(state.hotel.nightAuditConfigJson);
  if (session.role === "FRONT_DESK" && !cfg.allowFrontDeskAudit) {
    return NextResponse.json({ error: "Front Desk is not permitted to close Night Audit." }, { status: 403 });
  }

  const [allCharges, allPayments, otaDrafts, pastAudits] = await Promise.all([
    repo.charges(session.hotelId),
    repo.payments(session.hotelId),
    repo.otaDrafts(session.hotelId),
    repo.nightAudits(session.hotelId),
  ]);

  const preview = computeNightAuditPreview(
    state.hotel,
    state.rooms,
    state.reservations,
    allCharges,
    allPayments,
    otaDrafts,
    pastAudits
  );

  // Idempotent guard: if businessDate is already closed, never double-post or re-close
  if (preview.isAlreadyClosed) {
    const existing = await repo.nightAuditByDate(session.hotelId, preview.businessDate);
    return NextResponse.json({ ok: true, alreadyClosed: true, audit: existing });
  }

  // 1. Validate every exception is either resolved (not present) or explicitly carried with a reason
  const carries: Record<string, { reason: string }> = body.carries || {};
  const carriedList: { id: string; title: string; disposition: string; reason: string }[] = [];
  for (const exc of preview.exceptions) {
    const c = carries[exc.id];
    if (!c || !String(c.reason || "").trim()) {
      return NextResponse.json(
        {
          error: `Unresolved exception "${exc.title}" must be actioned or explicitly carried over with a reason.`,
          exceptionId: exc.id,
        },
        { status: 400 }
      );
    }
    carriedList.push({
      id: exc.id,
      title: exc.title,
      disposition: "carried",
      reason: String(c.reason).trim(),
    });
  }

  // 2. Validate cash reconciliation & variance threshold
  const cashCountedPaisa = toPaisa(Number(body.cashCountedRs ?? preview.cashReconciliation.cashExpectedPaisa / 100));
  const cashExpectedPaisa = preview.cashReconciliation.cashExpectedPaisa;
  const cashVariancePaisa = cashCountedPaisa - cashExpectedPaisa;
  const varianceReason = String(body.varianceReason || "").trim();
  const varianceApprovedBy = String(body.varianceApprovedBy || "").trim();

  if (Math.abs(cashVariancePaisa) > cfg.cashVarianceThresholdPaisa) {
    if (!varianceReason) {
      return NextResponse.json(
        {
          error: `Cash variance ${money(cashVariancePaisa)} exceeds threshold (${money(cfg.cashVarianceThresholdPaisa)}). A written reason is required.`,
        },
        { status: 400 }
      );
    }
    const isManagerOrOwner = ["OWNER", "MANAGER"].includes(session.role);
    if (!isManagerOrOwner && !varianceApprovedBy) {
      return NextResponse.json(
        {
          error: `Cash variance exceeds threshold. Owner or Manager acknowledgement is required.`,
        },
        { status: 403 }
      );
    }
  }

  // 3. Idempotent automatic postings (room rate + configured tax/service charge)
  let postedRoomPaisa = 0;
  let postedTaxPaisa = 0;
  for (const item of preview.autoPostings.items) {
    const rKey = roomPostingIdempotencyKey(preview.businessDate, item.reservationId);
    const existingRoom = await repo.chargeByIdempotency(session.hotelId, rKey);
    if (!existingRoom && item.roomRatePaisa > 0) {
      await repo.insertCharge({
        id: newId(),
        hotelId: session.hotelId,
        reservationId: item.reservationId,
        label: `Nightly Room Charge (${preview.businessDate})`,
        amount: item.roomRatePaisa,
        businessDate: preview.businessDate,
        idempotencyKey: rKey,
        createdById: session.userId,
      });
      postedRoomPaisa += item.roomRatePaisa;
    }

    if (item.taxPaisa > 0) {
      const tKey = taxPostingIdempotencyKey(preview.businessDate, item.reservationId);
      const existingTax = await repo.chargeByIdempotency(session.hotelId, tKey);
      if (!existingTax) {
        await repo.insertCharge({
          id: newId(),
          hotelId: session.hotelId,
          reservationId: item.reservationId,
          label: `Nightly Tax & Service (${preview.businessDate})`,
          amount: item.taxPaisa,
          businessDate: preview.businessDate,
          idempotencyKey: tKey,
          createdById: session.userId,
        });
        postedTaxPaisa += item.taxPaisa;
      }
    }
  }

  const now = new Date().toISOString();
  const auditRow = {
    id: newId(),
    hotelId: session.hotelId,
    businessDate: preview.businessDate,
    status: "closed",
    closedAt: now,
    closedById: session.userId,
    closedByName: session.name,
    roomRevenuePaisa: preview.nightMetrics.roomRevenuePaisa,
    taxTotalPaisa: preview.autoPostings.taxTotalPaisa,
    collectedNetPaisa: preview.cashReconciliation.totalNetPaisa,
    cashExpectedPaisa,
    cashCountedPaisa,
    cashVariancePaisa,
    varianceReason: varianceReason || null,
    varianceApprovedBy: varianceApprovedBy || (["OWNER", "MANAGER"].includes(session.role) ? session.name : null),
    exceptionsJson: JSON.stringify(carriedList),
    reportJson: JSON.stringify({
      nightMetrics: preview.nightMetrics,
      cashReconciliation: preview.cashReconciliation,
      postedRoomPaisa,
      postedTaxPaisa,
    }),
    createdAt: now,
  };

  await repo.insertNightAudit(auditRow);
  const nextBusinessDate = addDays(preview.businessDate, 1);
  await repo.setBusinessDate(session.hotelId, nextBusinessDate);
  await audit(
    session.hotelId,
    session,
    `Night Audit closed for ${preview.businessDate} → advanced to ${nextBusinessDate} (Room ${money(postedRoomPaisa)}, Tax ${money(postedTaxPaisa)}, Variance ${money(cashVariancePaisa)}, Carried ${carriedList.length})`
  );

  return NextResponse.json({
    ok: true,
    closedBusinessDate: preview.businessDate,
    nextBusinessDate,
    postedRoomPaisa,
    postedTaxPaisa,
    audit: auditRow,
  });
}
