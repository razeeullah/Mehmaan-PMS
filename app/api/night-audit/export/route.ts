import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { audit } from "@/lib/data";
import { repo } from "@/lib/db";
import { money } from "@/lib/core";
import { buildNightAuditExcelXml, type NightAuditPreview } from "@/lib/night-audit";

function escHtml(v: unknown): string {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export async function GET(req: Request) {
  const session = await getSession();
  if (!session || session.role === "HOUSEKEEPING") {
    return NextResponse.json({ error: "Not authorized." }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const date = searchParams.get("date") || "";
  const output = searchParams.get("output") || "print";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return NextResponse.json({ error: "Valid ?date=YYYY-MM-DD required." }, { status: 400 });
  }

  const [hotel, auditRow] = await Promise.all([
    repo.hotelById(session.hotelId),
    repo.nightAuditByDate(session.hotelId, date),
  ]);
  if (!hotel || !auditRow) {
    return NextResponse.json({ error: "Closed Night Audit report not found for that date." }, { status: 404 });
  }

  await audit(session.hotelId, session, `Night Audit report exported (${date}, ${output.toUpperCase()})`);

  if (output === "excel") {
    const xml = buildNightAuditExcelXml(auditRow, hotel.name);
    return new NextResponse(xml, {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.ms-excel; charset=utf-8",
        "Content-Disposition": `attachment; filename="night-audit-${date}.xls"`,
      },
    });
  }

  const report = JSON.parse(auditRow.reportJson) as {
    nightMetrics: NightAuditPreview["nightMetrics"];
    cashReconciliation: NightAuditPreview["cashReconciliation"];
  };
  const exceptions = JSON.parse(auditRow.exceptionsJson) as {
    title: string;
    disposition: string;
    reason?: string;
  }[];

  const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<title>Night Audit Report — ${escHtml(hotel.name)} (${escHtml(date)})</title>
<style>
  @page { margin: 14mm; @bottom-right { content: "Page " counter(page) " of " counter(pages); font-size: 10px; color: #64748b; } }
  body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; padding: 20px; font-size: 12px; }
  h1 { margin: 0 0 4px; font-size: 19px; }
  h2 { margin: 16px 0 6px; font-size: 14px; border-bottom: 1px solid #cbd5e1; padding-bottom: 4px; }
  .meta { color: #475569; font-size: 11px; margin-bottom: 12px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
  th, td { border: 1px solid #cbd5e1; padding: 5px 8px; text-align: left; }
  th { background: #f1f5f9; font-size: 11px; }
  td.num, th.num { text-align: right; }
  @media print { .no-print { display: none; } body { padding: 0; } }
</style>
</head>
<body>
  <button class="no-print" onclick="window.print()" style="margin-bottom:12px;padding:6px 14px;">Print / Save PDF</button>
  <h1>${escHtml(hotel.name)} — Night Audit Report</h1>
  <div class="meta">Business Date: <strong>${escHtml(auditRow.businessDate)}</strong> · Closed by: ${escHtml(auditRow.closedByName || "Staff")} at ${escHtml(auditRow.closedAt)}</div>
  <table>
    <tbody>
      <tr><th>Occupancy</th><td>${report.nightMetrics.occupiedRooms} / ${report.nightMetrics.sellableRooms} (${report.nightMetrics.occupancyPct}%)</td><th>ADR / RevPAR</th><td>${money(report.nightMetrics.adrPaisa)} / ${money(report.nightMetrics.revparPaisa)}</td></tr>
      <tr><th>Room Revenue</th><td>${money(auditRow.roomRevenuePaisa)}</td><th>Tax Total</th><td>${money(auditRow.taxTotalPaisa)}</td></tr>
      <tr><th>Net Collected</th><td>${money(auditRow.collectedNetPaisa)}</td><th>Cash Expected / Counted</th><td>${money(auditRow.cashExpectedPaisa)} / ${money(auditRow.cashCountedPaisa)}</td></tr>
      <tr><th>Cash Variance</th><td>${money(auditRow.cashVariancePaisa)}</td><th>Variance Reason / Approval</th><td>${escHtml(auditRow.varianceReason || "—")} (${escHtml(auditRow.varianceApprovedBy || "—")})</td></tr>
    </tbody>
  </table>
  <h2>Collections by Payment Method</h2>
  <table>
    <thead><tr><th>Method</th><th class="num">Txns</th><th class="num">Collected</th><th class="num">Refunded</th><th class="num">Net</th></tr></thead>
    <tbody>
      ${report.cashReconciliation.byMethod.map((m) => `<tr><td>${escHtml(m.method)}</td><td class="num">${m.count}</td><td class="num">${money(m.collectedPaisa)}</td><td class="num">${money(m.refundedPaisa)}</td><td class="num">${money(m.netPaisa)}</td></tr>`).join("")}
    </tbody>
  </table>
  <h2>Carried Exceptions (${exceptions.length})</h2>
  <table>
    <thead><tr><th>Exception</th><th>Disposition</th><th>Reason</th></tr></thead>
    <tbody>
      ${exceptions.length ? exceptions.map((e) => `<tr><td>${escHtml(e.title)}</td><td>${escHtml(e.disposition)}</td><td>${escHtml(e.reason || "")}</td></tr>`).join("") : `<tr><td colspan="3">No exceptions carried.</td></tr>`}
    </tbody>
  </table>
</body>
</html>`;

  return new NextResponse(html, {
    status: 200,
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}
