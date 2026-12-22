import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { audit, getHotelState } from "@/lib/data";
import { repo } from "@/lib/db";
import { money } from "@/lib/core";
import { karachiTodayISO } from "@/lib/owner-pack";
import {
  computeMonthlyTaxPack,
  issueTaxInvoice,
  parseTaxProfileConfig,
  retryTaxInvoiceSubmission,
  voidTaxInvoiceWithCreditNote,
} from "@/lib/tax-invoicing";

function xmlEsc(v: unknown): string {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function xmlRow(cells: (string | number)[]): string {
  return (
    "<Row>" +
    cells
      .map((c) =>
        typeof c === "number"
          ? `<Cell><Data ss:Type="Number">${c}</Data></Cell>`
          : `<Cell><Data ss:Type="String">${xmlEsc(c)}</Data></Cell>`
      )
      .join("") +
    "</Row>"
  );
}

export async function GET(req: Request) {
  const session = await getSession();
  if (!session || session.role === "HOUSEKEEPING") {
    return NextResponse.json({ error: "Not authorized." }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const month = searchParams.get("month") || karachiTodayISO().slice(0, 7);
  const output = searchParams.get("output") || "json";

  const [state, invoices] = await Promise.all([
    getHotelState(session.hotelId),
    repo.taxInvoices(session.hotelId),
  ]);

  const pack = computeMonthlyTaxPack(state.hotel, invoices, month);

  if (output === "excel") {
    await audit(session.hotelId, session, `Monthly Tax Pack exported (${month}, Excel)`);
    const summaryRows = [
      xmlRow(["Hotel", state.hotel.name]),
      xmlRow(["Province", pack.config.province]),
      xmlRow(["Authority", pack.config.authority]),
      xmlRow(["NTN", pack.config.ntn || "Not set"]),
      xmlRow(["STRN", pack.config.strn || "Not set"]),
      xmlRow(["Month", month]),
      xmlRow(["Invoices Issued", pack.summary.invoiceCount]),
      xmlRow(["Credit Notes", pack.summary.creditNoteCount]),
      xmlRow(["Net Taxable Sales (PKR)", Math.round(pack.summary.netTaxableSalesPaisa / 100)]),
      xmlRow(["Cash Taxable (PKR)", Math.round(pack.summary.cashTaxablePaisa / 100)]),
      xmlRow(["Cash Tax (PKR)", Math.round(pack.summary.cashTaxPaisa / 100)]),
      xmlRow(["Digital Taxable (PKR)", Math.round(pack.summary.digitalTaxablePaisa / 100)]),
      xmlRow(["Digital Tax (PKR)", Math.round(pack.summary.digitalTaxPaisa / 100)]),
      xmlRow(["Bed Tax (PKR)", Math.round(pack.summary.bedTaxPaisa / 100)]),
      xmlRow(["Total Tax Collected (PKR)", Math.round(pack.summary.totalTaxCollectedPaisa / 100)]),
    ].join("");

    const regRows = [
      xmlRow(["Invoice No", "Kind", "Date", "Guest", "Method", "Subtotal (PKR)", "Tax (PKR)", "Total (PKR)", "Authority Status"]),
      ...[...pack.invoices, ...pack.creditNotes].map((i) =>
        xmlRow([
          i.invoiceNumber,
          i.kind,
          i.createdAt.slice(0, 10),
          i.guestName,
          i.paymentMethod,
          Math.round(i.subtotalPaisa / 100),
          Math.round(i.totalTaxPaisa / 100),
          Math.round(i.totalPaisa / 100),
          i.authorityStatus,
        ])
      ),
    ].join("");

    const unsubRows = [
      xmlRow(["Invoice No", "Date", "Guest", "Total (PKR)", "Status", "Authority Response"]),
      ...pack.unsubmittedOrRejected.map((i) =>
        xmlRow([
          i.invoiceNumber,
          i.createdAt.slice(0, 10),
          i.guestName,
          Math.round(i.totalPaisa / 100),
          i.authorityStatus,
          i.authorityResponseJson || "",
        ])
      ),
    ].join("");

    const xml = `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
  <Worksheet ss:Name="Tax_Summary"><Table>${summaryRows}</Table></Worksheet>
  <Worksheet ss:Name="Invoice_Register"><Table>${regRows}</Table></Worksheet>
  <Worksheet ss:Name="Unsubmitted_Rejected"><Table>${unsubRows}</Table></Worksheet>
</Workbook>`;

    return new NextResponse(xml, {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.ms-excel; charset=utf-8",
        "Content-Disposition": `attachment; filename="tax-pack-${month}.xls"`,
      },
    });
  }

  if (output === "print") {
    await audit(session.hotelId, session, `Monthly Tax Pack exported (${month}, PDF/Print)`);
    const html = `<!doctype html>
<html><head><meta charset="utf-8"><title>Monthly Tax Pack — ${xmlEsc(state.hotel.name)} (${xmlEsc(month)})</title>
<style>
  @page { margin: 14mm; @bottom-right { content: "Page " counter(page) " of " counter(pages); font-size: 10px; color: #64748b; } }
  body { font-family: system-ui, sans-serif; color: #0f172a; padding: 20px; font-size: 12px; }
  table { width: 100%; border-collapse: collapse; margin: 10px 0 16px; }
  th, td { border: 1px solid #cbd5e1; padding: 5px 8px; text-align: left; }
  th { background: #f1f5f9; }
  td.num, th.num { text-align: right; }
  @media print { .no-print { display: none; } body { padding: 0; } }
</style></head>
<body>
  <button class="no-print" onclick="window.print()" style="margin-bottom:12px;padding:6px 14px;">Print / Save PDF</button>
  <h1>${xmlEsc(state.hotel.name)} — Monthly Tax Pack (${xmlEsc(month)})</h1>
  <p>Province: <strong>${xmlEsc(pack.config.province)}</strong> · Authority: <strong>${xmlEsc(pack.config.authority)}</strong> · NTN: ${xmlEsc(pack.config.ntn || "Not set")} · STRN: ${xmlEsc(pack.config.strn || "Not set")}</p>
  <p>Configured Rates: Cash ${pack.config.cashRatePct}% · Digital ${pack.config.digitalRatePct}% · Food ${pack.config.foodRatePct}% · Services ${pack.config.servicesRatePct}% · Bed Tax: ${pack.config.bedTaxMode} (${pack.config.bedTaxValue})</p>
  <table>
    <tbody>
      <tr><th>Net Taxable Sales</th><td class="num">${money(pack.summary.netTaxableSalesPaisa)}</td><th>Total Tax Collected</th><td class="num">${money(pack.summary.totalTaxCollectedPaisa)}</td></tr>
      <tr><th>Cash Taxable / Tax</th><td class="num">${money(pack.summary.cashTaxablePaisa)} / ${money(pack.summary.cashTaxPaisa)}</td><th>Digital Taxable / Tax</th><td class="num">${money(pack.summary.digitalTaxablePaisa)} / ${money(pack.summary.digitalTaxPaisa)}</td></tr>
      <tr><th>Bed Tax Total</th><td class="num">${money(pack.summary.bedTaxPaisa)}</td><th>Unsubmitted / Rejected</th><td class="num">${pack.unsubmittedOrRejected.length}</td></tr>
    </tbody>
  </table>
  <h2>Invoice &amp; Credit Note Register</h2>
  <table>
    <thead><tr><th>Number</th><th>Kind</th><th>Date</th><th>Guest</th><th>Method</th><th class="num">Subtotal</th><th class="num">Tax</th><th class="num">Total</th><th>Status</th></tr></thead>
    <tbody>
      ${[...pack.invoices, ...pack.creditNotes].map((i) => `<tr><td>${xmlEsc(i.invoiceNumber)}</td><td>${xmlEsc(i.kind)}</td><td>${xmlEsc(i.createdAt.slice(0, 10))}</td><td>${xmlEsc(i.guestName)}</td><td>${xmlEsc(i.paymentMethod)}</td><td class="num">${money(i.subtotalPaisa)}</td><td class="num">${money(i.totalTaxPaisa)}</td><td class="num">${money(i.totalPaisa)}</td><td>${xmlEsc(i.authorityStatus)}</td></tr>`).join("")}
    </tbody>
  </table>
</body></html>`;
    return new NextResponse(html, { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } });
  }

  return NextResponse.json({
    pack,
    reservations: state.reservations
      .filter((r) => ["checked_in", "checked_out"].includes(r.status))
      .map((r) => ({ id: r.id, guestName: r.guest.name, roomNumber: r.room.number, checkIn: r.checkIn, checkOut: r.checkOut })),
  });
}

export async function POST(req: Request) {
  const session = await getSession();
  if (!session || session.role === "HOUSEKEEPING") {
    return NextResponse.json({ error: "Not authorized." }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const action = String(body.action || "");

  if (action === "save_tax_profile") {
    if (!["OWNER", "MANAGER", "ACCOUNTANT"].includes(session.role)) {
      return NextResponse.json({ error: "Owner, Manager, or Accountant role required." }, { status: 403 });
    }
    const hotel = await repo.hotelById(session.hotelId);
    const existing = parseTaxProfileConfig(hotel?.taxConfigJson);
    const nextCfg = {
      ...existing,
      province: String(body.province || existing.province),
      authority: ["none", "PRA", "FBR", "SRB", "KPRA", "BRA"].includes(body.authority) ? body.authority : existing.authority,
      ntn: String(body.ntn ?? existing.ntn).trim(),
      strn: String(body.strn ?? existing.strn).trim(),
      posId: String(body.posId ?? existing.posId).trim(),
      taxLabel: String(body.taxLabel || existing.taxLabel).trim(),
      cashRatePct: Math.max(0, Number(body.cashRatePct ?? existing.cashRatePct)),
      digitalRatePct: Math.max(0, Number(body.digitalRatePct ?? existing.digitalRatePct)),
      foodRatePct: Math.max(0, Number(body.foodRatePct ?? existing.foodRatePct)),
      servicesRatePct: Math.max(0, Number(body.servicesRatePct ?? existing.servicesRatePct)),
      bedTaxMode: ["none", "percent", "per_night_pkr"].includes(body.bedTaxMode) ? body.bedTaxMode : existing.bedTaxMode,
      bedTaxValue: Math.max(0, Number(body.bedTaxValue ?? existing.bedTaxValue)),
      invoicePrefix: String(body.invoicePrefix || existing.invoicePrefix).trim() || "INV-",
      adapterEnabled: body.adapterEnabled !== undefined ? Boolean(body.adapterEnabled) : existing.adapterEnabled,
      adapterMode: body.adapterMode === "production" ? "production" : "sandbox",
    };
    await repo.setHotelTaxConfig(session.hotelId, JSON.stringify(nextCfg));
    await audit(session.hotelId, session, `Tax profile updated (${nextCfg.province} / ${nextCfg.authority}, adapter=${nextCfg.adapterEnabled ? nextCfg.adapterMode : "off"})`);
    return NextResponse.json({ ok: true, config: nextCfg });
  }

  if (action === "issue") {
    const res = await issueTaxInvoice(
      session.hotelId,
      {
        reservationId: String(body.reservationId || ""),
        paymentMethod: String(body.paymentMethod || "Cash"),
        buyerNtn: body.buyerNtn ? String(body.buyerNtn) : undefined,
        simulateOffline: Boolean(body.simulateOffline),
      },
      session
    );
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
    return NextResponse.json({ ok: true, invoice: res.invoice });
  }

  if (action === "credit_note") {
    const res = await voidTaxInvoiceWithCreditNote(
      session.hotelId,
      String(body.invoiceId || ""),
      String(body.reason || ""),
      session
    );
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
    return NextResponse.json({ ok: true, creditNote: res.creditNote });
  }

  if (action === "retry") {
    const res = await retryTaxInvoiceSubmission(
      session.hotelId,
      String(body.invoiceId || ""),
      session,
      body.buyerNtn !== undefined ? String(body.buyerNtn) : undefined
    );
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
    return NextResponse.json({ ok: true, invoice: res.invoice });
  }

  return NextResponse.json({ error: "Unknown action." }, { status: 400 });
}
