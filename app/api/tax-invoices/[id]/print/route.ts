import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { repo } from "@/lib/db";
import { money } from "@/lib/core";
import { parseTaxProfileConfig } from "@/lib/tax-invoicing";

function esc(v: unknown) {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session || session.role === "HOUSEKEEPING") {
    return NextResponse.json({ error: "Not authorized." }, { status: 403 });
  }
  const { id } = await params;
  const [hotel, inv] = await Promise.all([
    repo.hotelById(session.hotelId),
    repo.taxInvoiceById(session.hotelId, id),
  ]);
  if (!hotel || !inv) {
    return NextResponse.json({ error: "Tax invoice not found." }, { status: 404 });
  }
  const cfg = parseTaxProfileConfig(hotel.taxConfigJson);

  const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<title>${esc(inv.invoiceNumber)} — ${esc(hotel.name)}</title>
<style>
  body { font-family: system-ui, sans-serif; color: #0f172a; padding: 24px; max-width: 720px; margin: 0 auto; font-size: 13px; }
  h1 { margin: 0 0 4px; font-size: 20px; }
  table { width: 100%; border-collapse: collapse; margin: 14px 0; }
  th, td { border: 1px solid #cbd5e1; padding: 6px 10px; text-align: left; }
  th { background: #f1f5f9; }
  td.num { text-align: right; }
  .qr { border: 1px dashed #64748b; padding: 10px; background: #f8fafc; font-family: monospace; font-size: 11px; margin-top: 12px; }
  @media print { .no-print { display: none; } }
</style>
</head>
<body>
  <button class="no-print" onclick="window.print()" style="margin-bottom:12px;padding:6px 14px;">Print / Save PDF</button>
  <h1>${esc(hotel.name)} — ${inv.kind === "credit_note" ? "CREDIT NOTE" : "TAX INVOICE"}</h1>
  <p>
    Invoice #: <strong>${esc(inv.invoiceNumber)}</strong> · Date: ${esc(inv.createdAt.slice(0, 10))}<br>
    Province: ${esc(cfg.province)} · NTN: ${esc(cfg.ntn || "Not set")} · STRN: ${esc(cfg.strn || "Not set")}<br>
    Guest: <strong>${esc(inv.guestName)}</strong>${inv.buyerNtn ? ` · Buyer NTN: ${esc(inv.buyerNtn)}` : ""} · Payment: ${esc(inv.paymentMethod)} (${esc(inv.paymentClass)})
  </p>
  ${inv.voidReason ? `<p style="color:#991b1b"><strong>Void / Credit Note Reason:</strong> ${esc(inv.voidReason)}</p>` : ""}
  <table>
    <tbody>
      <tr><th>Taxable Subtotal</th><td class="num">${money(inv.subtotalPaisa)}</td></tr>
      <tr><th>Room Tax</th><td class="num">${money(inv.roomTaxPaisa)}</td></tr>
      <tr><th>Food Tax</th><td class="num">${money(inv.foodTaxPaisa)}</td></tr>
      <tr><th>Services Tax</th><td class="num">${money(inv.servicesTaxPaisa)}</td></tr>
      <tr><th>Bed Tax</th><td class="num">${money(inv.bedTaxPaisa)}</td></tr>
      <tr><th>Total Tax</th><td class="num"><strong>${money(inv.totalTaxPaisa)}</strong></td></tr>
      <tr><th>Grand Total</th><td class="num"><strong>${money(inv.totalPaisa)}</strong></td></tr>
    </tbody>
  </table>
  <p>Authority: <strong>${esc(inv.authority)}</strong> · Status: <strong>${esc(inv.authorityStatus)}</strong>${inv.authorityInvoiceNo ? ` · Authority Invoice #: <strong>${esc(inv.authorityInvoiceNo)}</strong>` : ""}</p>
  ${
    inv.qrPayload
      ? `<div class="qr"><strong>QR Verification Payload:</strong><br>${esc(inv.qrPayload)}</div>`
      : `<p style="color:#475569;font-size:11px;">Not integrated with live PRA/FBR production authority.</p>`
  }
</body>
</html>`;

  return new NextResponse(html, { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } });
}
