import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getHotelState, audit } from "@/lib/data";
import { repo } from "@/lib/db";
import { money } from "@/lib/core";
import {
  buildOwnerPackExcelXml,
  computeOwnerPack,
  lastCompletedMonthKarachi,
} from "@/lib/owner-pack";

const ALLOWED_ROLES = ["OWNER", "MANAGER", "ACCOUNTANT"];

function escHtml(v: unknown): string {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function deltaLabel(curr: number, prev: number, isMoney = false): string {
  const diff = curr - prev;
  if (diff === 0) return "No change";
  const sign = diff > 0 ? "+" : "-";
  const abs = Math.abs(diff);
  return isMoney ? `${sign}${money(abs)}` : `${sign}${abs.toFixed(1)}%`;
}

export async function GET(req: Request) {
  const session = await getSession();
  if (!session || !ALLOWED_ROLES.includes(session.role)) {
    return NextResponse.json(
      { error: "Owner, Manager, or Accountant role required." },
      { status: 403 }
    );
  }

  const { searchParams } = new URL(req.url);
  const monthParam = searchParams.get("month") || lastCompletedMonthKarachi();
  if (!/^\d{4}-\d{2}$/.test(monthParam)) {
    return NextResponse.json({ error: "Invalid month format (expected YYYY-MM)." }, { status: 400 });
  }
  const output = searchParams.get("output") || "json";

  const state = await getHotelState(session.hotelId);
  if (!state.hotel) {
    return NextResponse.json({ error: "Hotel not found." }, { status: 404 });
  }

  const [allCharges, allPayments] = await Promise.all([
    repo.charges(session.hotelId),
    repo.payments(session.hotelId),
  ]);

  const pack = computeOwnerPack(
    state.hotel,
    state.rooms,
    state.reservations,
    allCharges,
    allPayments,
    monthParam
  );

  if (output === "excel") {
    await audit(session.hotelId, session, `Monthly Owner Pack exported (${monthParam}, Excel)`);
    const xml = buildOwnerPackExcelXml(pack, state.hotel.name);
    return new NextResponse(xml, {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.ms-excel; charset=utf-8",
        "Content-Disposition": `attachment; filename="owner-pack-${monthParam}.xls"`,
      },
    });
  }

  if (output === "print") {
    await audit(session.hotelId, session, `Monthly Owner Pack exported (${monthParam}, PDF/Print)`);
    const licenseLine = state.hotel.registerLicenseNo
      ? ` · Reg/Licence: ${escHtml(state.hotel.registerLicenseNo)}`
      : "";
    const addressLine = state.hotel.address ? escHtml(state.hotel.address) : escHtml(state.hotel.city);
    const totalDuesPaisa = pack.duesAging.reduce((s, d) => s + d.balancePaisa, 0);
    const totalCommissionPaisa = pack.commissions.byChannel.reduce((s, c) => s + c.commissionPaisa, 0);

    const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<title>Monthly Owner Pack — ${escHtml(state.hotel.name)} (${escHtml(pack.month)})</title>
<style>
  @page { margin: 14mm; @bottom-right { content: "Page " counter(page) " of " counter(pages); font-size: 10px; color: #64748b; } }
  body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; padding: 20px; font-size: 12px; line-height: 1.45; }
  h1 { margin: 0 0 2px; font-size: 20px; }
  h2 { margin: 18px 0 8px; font-size: 14px; border-bottom: 1px solid #cbd5e1; padding-bottom: 4px; color: #1e293b; }
  .meta { color: #475569; font-size: 11px; margin-bottom: 14px; }
  .kpi-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 14px; }
  .kpi { border: 1px solid #cbd5e1; border-radius: 6px; padding: 8px 10px; background: #f8fafc; }
  .kpi .lbl { font-size: 10px; text-transform: uppercase; color: #64748b; }
  .kpi .val { font-size: 15px; font-weight: 700; margin-top: 2px; }
  .kpi .sub { font-size: 10px; color: #475569; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
  th, td { border: 1px solid #cbd5e1; padding: 5px 8px; text-align: left; }
  th { background: #f1f5f9; font-weight: 600; font-size: 11px; }
  td.num, th.num { text-align: right; font-variant-numeric: tabular-nums; }
  .banner { padding: 8px 10px; border-radius: 6px; font-size: 11px; margin-bottom: 12px; border: 1px solid #cbd5e1; }
  .ok { background: #ecfdf5; border-color: #6ee7b7; color: #065f46; }
  .warn { background: #fef2f2; border-color: #fca5a5; color: #991b1b; }
  .note { font-size: 11px; color: #475569; }
  .print-btn { margin-bottom: 12px; padding: 6px 14px; cursor: pointer; }
  @media print { .no-print { display: none; } body { padding: 0; } }
</style>
</head>
<body>
  <button class="no-print print-btn" onclick="window.print()">Print / Save as PDF</button>
  <h1>${escHtml(state.hotel.name)} — Monthly Owner &amp; Accountant Pack</h1>
  <div class="meta">
    Period: <strong>${escHtml(pack.month)}</strong> (compared vs ${escHtml(pack.prevMonth)}) · ${addressLine}${licenseLine} · Timezone: Asia/Karachi
  </div>

  <div class="banner ${pack.reconciliation.revenueTiesOut && pack.reconciliation.paymentsTieOut ? "ok" : "warn"}">
    <strong>Reconciliation Check:</strong>
    Revenue ties out to raw folio charges: <strong>${pack.reconciliation.revenueTiesOut ? "YES" : "MISMATCH"}</strong> (${money(pack.reconciliation.folioChargesSumPaisa)}) ·
    Payments tie out to raw folio payments: <strong>${pack.reconciliation.paymentsTieOut ? "YES" : "MISMATCH"}</strong> (${money(pack.reconciliation.folioPaymentsSumPaisa)}) ·
    Negative-balance folios: <strong>${pack.reconciliation.negativeBalanceFolios.length}</strong> ·
    Orphan ledger entries: <strong>${pack.reconciliation.orphanCount}</strong>
  </div>

  <div class="kpi-grid">
    <div class="kpi"><div class="lbl">Total Revenue</div><div class="val">${money(pack.kpis.totalRevenuePaisa)}</div><div class="sub">vs prev: ${deltaLabel(pack.kpis.totalRevenuePaisa, pack.prevKpis.totalRevenuePaisa, true)}</div></div>
    <div class="kpi"><div class="lbl">Net Collected</div><div class="val">${money(pack.kpis.collectedNetPaisa)}</div><div class="sub">vs prev: ${deltaLabel(pack.kpis.collectedNetPaisa, pack.prevKpis.collectedNetPaisa, true)}</div></div>
    <div class="kpi"><div class="lbl">Occupancy</div><div class="val">${pack.kpis.occupancyPct.toFixed(1)}%</div><div class="sub">vs prev: ${deltaLabel(pack.kpis.occupancyPct, pack.prevKpis.occupancyPct)}</div></div>
    <div class="kpi"><div class="lbl">ADR / RevPAR</div><div class="val">${money(pack.kpis.adrPaisa)} / ${money(pack.kpis.revparPaisa)}</div><div class="sub">Nights sold: ${pack.kpis.roomNightsSold} · Avg stay: ${pack.kpis.avgStayNights.toFixed(1)}n</div></div>
  </div>
  <p class="note">Room Revenue: ${money(pack.kpis.roomRevenuePaisa)} · Extras: ${money(pack.kpis.extrasRevenuePaisa)} · Discounts: ${money(pack.kpis.discountsPaisa)} · Refunds: ${money(pack.kpis.refundsPaisa)} · Cancellations/No-shows: ${pack.kpis.cancellationsCount}</p>

  <h2>1. Revenue by Booking Source</h2>
  <table>
    <thead><tr><th>Source</th><th class="num">Bookings</th><th class="num">Revenue</th></tr></thead>
    <tbody>
      ${pack.bySource.map((s) => `<tr><td>${escHtml(s.source)}</td><td class="num">${s.bookings}</td><td class="num">${money(s.revenuePaisa)}</td></tr>`).join("")}
      <tr><th>Total</th><th class="num">${pack.kpis.bookingsCount}</th><th class="num">${money(pack.kpis.totalRevenuePaisa)}</th></tr>
    </tbody>
  </table>

  <h2>2. Collections by Payment Method</h2>
  <table>
    <thead><tr><th>Method</th><th class="num">Txns</th><th class="num">Collected</th><th class="num">Refunded</th><th class="num">Net</th></tr></thead>
    <tbody>
      ${pack.byMethod.map((m) => `<tr><td>${escHtml(m.method)}</td><td class="num">${m.count}</td><td class="num">${money(m.collectedPaisa)}</td><td class="num">${money(m.refundedPaisa)}</td><td class="num">${money(m.netPaisa)}</td></tr>`).join("")}
      <tr><th>Total Net</th><th class="num">${pack.byMethod.reduce((s, m) => s + m.count, 0)}</th><th class="num">${money(pack.byMethod.reduce((s, m) => s + m.collectedPaisa, 0))}</th><th class="num">${money(pack.kpis.refundsPaisa)}</th><th class="num">${money(pack.kpis.collectedNetPaisa)}</th></tr>
    </tbody>
  </table>

  <h2>3. Tax View (${escHtml(pack.taxConfig.taxLabel)})</h2>
  <p class="note">Configured hotel rates applied: Cash ${pack.taxConfig.cashRatePct}% · Digital (Card / JazzCash / Easypaisa / Bank) ${pack.taxConfig.digitalRatePct}%. Calculated on collections; verify against provincial rules.</p>
  <table>
    <thead><tr><th>Category</th><th class="num">Taxable Collections</th><th class="num">Configured Rate</th><th class="num">Estimated Tax</th></tr></thead>
    <tbody>
      <tr><td>Cash</td><td class="num">${money(pack.taxSplit.cashCollectionsPaisa)}</td><td class="num">${pack.taxSplit.cashTaxRatePct}%</td><td class="num">${money(pack.taxSplit.cashTaxPaisa)}</td></tr>
      <tr><td>Digital (Card / Wallets / Bank)</td><td class="num">${money(pack.taxSplit.digitalCollectionsPaisa)}</td><td class="num">${pack.taxSplit.digitalTaxRatePct}%</td><td class="num">${money(pack.taxSplit.digitalTaxPaisa)}</td></tr>
      <tr><th>Total Estimated Tax</th><th class="num">${money(pack.taxSplit.cashCollectionsPaisa + pack.taxSplit.digitalCollectionsPaisa)}</th><th class="num">—</th><th class="num">${money(pack.taxSplit.totalTaxPaisa)}</th></tr>
    </tbody>
  </table>

  <h2>4. OTA Commissions &amp; Direct Revenue</h2>
  <table>
    <thead><tr><th>Channel</th><th class="num">Bookings</th><th class="num">Gross Revenue</th><th class="num">Commission Payable</th><th class="num">Net Revenue</th></tr></thead>
    <tbody>
      ${pack.commissions.byChannel.map((c) => `<tr><td>${escHtml(c.channel)}</td><td class="num">${c.bookings}</td><td class="num">${money(c.grossPaisa)}</td><td class="num">${money(c.commissionPaisa)}</td><td class="num">${money(c.netPaisa)}</td></tr>`).join("")}
      <tr><th>Direct Bookings</th><th class="num">—</th><th class="num">${money(pack.commissions.directRevenuePaisa)}</th><th class="num">${money(0)}</th><th class="num">${money(pack.commissions.directRevenuePaisa)}</th></tr>
    </tbody>
  </table>
  <p class="note">Total OTA Commission Payable: <strong>${money(totalCommissionPaisa)}</strong> · Estimated commission saved on direct bookings (at ${pack.taxConfig.directSavedEstimatePct}%): <strong>${money(pack.commissions.estimatedSavedPaisa)}</strong></p>

  <h2>5. Outstanding Dues Aging</h2>
  <p class="note">Guest folios only (BTC / corporate city ledger is not yet implemented in this schema).</p>
  <table>
    <thead><tr><th>Aging Bucket</th><th class="num">Folios</th><th class="num">Outstanding Balance</th></tr></thead>
    <tbody>
      ${pack.duesAging.map((d) => `<tr><td>${escHtml(d.bucket)}</td><td class="num">${d.count}</td><td class="num">${money(d.balancePaisa)}</td></tr>`).join("")}
      <tr><th>Total Outstanding Dues</th><th class="num">${pack.duesAging.reduce((s, d) => s + d.count, 0)}</th><th class="num">${money(totalDuesPaisa)}</th></tr>
    </tbody>
  </table>
</body>
</html>`;

    return new NextResponse(html, {
      status: 200,
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  }

  return NextResponse.json({ pack });
}
