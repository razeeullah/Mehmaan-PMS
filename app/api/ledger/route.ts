import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { audit } from "@/lib/data";
import { newId, nowISO, repo } from "@/lib/db";
import { money, toPaisa } from "@/lib/core";
import {
  billToCompanyAccount,
  computeLedgerSummary,
  recordAgentCommission,
  recordCompanyPayment,
} from "@/lib/pos-ledger";

const READ_ROLES = ["OWNER", "MANAGER", "ACCOUNTANT", "FRONT_DESK"];
const FINANCE_ROLES = ["OWNER", "MANAGER", "ACCOUNTANT"];

function esc(v: unknown) {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export async function GET(req: Request) {
  const session = await getSession();
  if (!session || !READ_ROLES.includes(session.role)) {
    return NextResponse.json({ error: "Not authorized for City Ledger." }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const accountId = searchParams.get("accountId");
  const output = searchParams.get("output") || "json";

  const [hotel, accounts, invoices, payments, commissions, reservations, guests] = await Promise.all([
    repo.hotelById(session.hotelId),
    repo.corporateAccounts(session.hotelId),
    repo.ledgerInvoices(session.hotelId),
    repo.ledgerPayments(session.hotelId),
    repo.agentCommissions(session.hotelId),
    repo.reservations(session.hotelId),
    repo.guests(session.hotelId),
  ]);

  if (output === "excel" || output === "print") {
    const targetAcc = accountId ? accounts.find((a) => a.id === accountId) : null;
    const filteredInv = accountId ? invoices.filter((i) => i.accountId === accountId) : invoices;
    await audit(session.hotelId, session, `BTC statement exported (${targetAcc?.name || "All Accounts"}, ${output})`);

    if (output === "excel") {
      const rows = [
        `<Row><Cell><Data ss:Type="String">Invoice</Data></Cell><Cell><Data ss:Type="String">Account</Data></Cell><Cell><Data ss:Type="String">Due Date</Data></Cell><Cell><Data ss:Type="String">Amount (PKR)</Data></Cell><Cell><Data ss:Type="String">Paid (PKR)</Data></Cell><Cell><Data ss:Type="String">Balance (PKR)</Data></Cell><Cell><Data ss:Type="String">Status</Data></Cell></Row>`,
        ...filteredInv.map((i) => {
          const acc = accounts.find((a) => a.id === i.accountId)?.name || "";
          return `<Row><Cell><Data ss:Type="String">${esc(i.invoiceNumber)}</Data></Cell><Cell><Data ss:Type="String">${esc(acc)}</Data></Cell><Cell><Data ss:Type="String">${esc(i.dueDate)}</Data></Cell><Cell><Data ss:Type="Number">${Math.round(i.amountPaisa / 100)}</Data></Cell><Cell><Data ss:Type="Number">${Math.round(i.paidPaisa / 100)}</Data></Cell><Cell><Data ss:Type="Number">${Math.round((i.amountPaisa - i.paidPaisa) / 100)}</Data></Cell><Cell><Data ss:Type="String">${esc(i.status)}</Data></Cell></Row>`;
        }),
      ].join("");
      const xml = `<?xml version="1.0"?><?mso-application progid="Excel.Sheet"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="City_Ledger"><Table>${rows}</Table></Worksheet></Workbook>`;
      return new NextResponse(xml, {
        status: 200,
        headers: {
          "Content-Type": "application/vnd.ms-excel; charset=utf-8",
          "Content-Disposition": `attachment; filename="btc-statement.xls"`,
        },
      });
    }

    const html = `<!doctype html><html><head><meta charset="utf-8"><title>City Ledger Statement</title>
<style>body{font-family:system-ui,sans-serif;padding:24px;font-size:12px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left}th{background:#f1f5f9}td.num{text-align:right}@media print{.no-print{display:none}}</style>
</head><body>
<button class="no-print" onclick="window.print()">Print / Save PDF</button>
<h1>${esc(hotel?.name)} — City Ledger Statement (${esc(targetAcc?.name || "All Corporate Accounts")})</h1>
<table><thead><tr><th>Invoice</th><th>Due</th><th>Amount</th><th>Paid</th><th>Balance</th><th>Status</th></tr></thead><tbody>
${filteredInv.map((i) => `<tr><td>${esc(i.invoiceNumber)}</td><td>${esc(i.dueDate)}</td><td class="num">${money(i.amountPaisa)}</td><td class="num">${money(i.paidPaisa)}</td><td class="num">${money(i.amountPaisa - i.paidPaisa)}</td><td>${esc(i.status)}</td></tr>`).join("")}
</tbody></table></body></html>`;
    return new NextResponse(html, { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } });
  }

  const gMap = new Map(guests.map((g) => [g.id, g]));
  const summary = computeLedgerSummary(accounts, invoices, payments);

  return NextResponse.json({
    accounts,
    invoices,
    payments,
    commissions,
    summary,
    reservations: reservations
      .filter((r) => ["confirmed", "checked_in", "checked_out"].includes(r.status))
      .map((r) => ({ id: r.id, guestName: gMap.get(r.guestId)?.name || "Guest", checkIn: r.checkIn, checkOut: r.checkOut })),
  });
}

export async function POST(req: Request) {
  const session = await getSession();
  if (!session || !READ_ROLES.includes(session.role)) {
    return NextResponse.json({ error: "Not authorized." }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const action = String(body.action || "");

  if (action === "create_account") {
    if (!FINANCE_ROLES.includes(session.role)) {
      return NextResponse.json({ error: "Owner, Manager, or Accountant role required." }, { status: 403 });
    }
    const name = String(body.name || "").trim();
    if (!name) return NextResponse.json({ error: "Account name is required." }, { status: 400 });
    const row = {
      id: newId(),
      hotelId: session.hotelId,
      kind: body.kind === "agent" ? "agent" : "corporate",
      name,
      contactName: body.contactName ? String(body.contactName).trim() : null,
      phone: body.phone ? String(body.phone).trim() : null,
      ntn: body.ntn ? String(body.ntn).trim() : null,
      paymentTerms: String(body.paymentTerms || "Net 30"),
      creditLimitPaisa: Math.max(0, toPaisa(Number(body.creditLimitRs || 0))),
      commissionPct: Math.max(0, Math.min(100, Number(body.commissionPct || 0))),
      active: 1,
      createdAt: nowISO(),
    };
    await repo.insertCorporateAccount(row);
    await audit(session.hotelId, session, `${row.kind} account created: ${row.name}`);
    return NextResponse.json({ ok: true, account: row });
  }

  if (action === "bill_btc") {
    const res = await billToCompanyAccount(
      session.hotelId,
      {
        accountId: String(body.accountId || ""),
        reservationId: body.reservationId ? String(body.reservationId) : undefined,
        description: String(body.description || "Corporate Stay"),
        amountRs: Number(body.amountRs || 0),
        dueDate: String(body.dueDate || ""),
        overrideReason: body.overrideReason ? String(body.overrideReason) : undefined,
      },
      session
    );
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
    return NextResponse.json({ ok: true, invoice: res.invoice });
  }

  if (action === "record_payment") {
    if (!FINANCE_ROLES.includes(session.role)) {
      return NextResponse.json({ error: "Owner, Manager, or Accountant role required." }, { status: 403 });
    }
    const res = await recordCompanyPayment(
      session.hotelId,
      {
        ledgerInvoiceId: String(body.ledgerInvoiceId || ""),
        amountRs: Number(body.amountRs || 0),
        method: String(body.method || "Bank transfer"),
        reference: body.reference ? String(body.reference) : undefined,
      },
      session
    );
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
    return NextResponse.json({ ok: true, status: res.newStatus });
  }

  if (action === "record_commission") {
    const res = await recordAgentCommission(
      session.hotelId,
      String(body.accountId || ""),
      String(body.reservationId || ""),
      session
    );
    if (!res.ok) return NextResponse.json({ error: res.error }, { status: res.status });
    return NextResponse.json({ ok: true, commission: res.commission });
  }

  if (action === "pay_commission") {
    if (!FINANCE_ROLES.includes(session.role)) {
      return NextResponse.json({ error: "Owner, Manager, or Accountant role required." }, { status: 403 });
    }
    await repo.markAgentCommissionPaid(session.hotelId, String(body.commissionId || ""), String(body.method || "Bank transfer"));
    await audit(session.hotelId, session, `Agent commission marked paid (${body.method || "Bank transfer"})`);
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unknown ledger action." }, { status: 400 });
}
