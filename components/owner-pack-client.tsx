"use client";

import { useState } from "react";
import { money } from "@/lib/core";
import { buildOwnerSummaryWhatsApp, type OwnerPack, type TaxConfig } from "@/lib/owner-pack";

type Props = {
  initialPack: OwnerPack;
  hotelName: string;
  hotelWhatsapp?: string | null;
};

function deltaBadge(curr: number, prev: number, isMoney = false) {
  const diff = curr - prev;
  if (diff === 0) return <span className="text-xs text-slate-500">0 vs prev</span>;
  const up = diff > 0;
  const text = isMoney ? `${up ? "+" : "-"}${money(Math.abs(diff))}` : `${up ? "+" : "-"}${Math.abs(diff).toFixed(1)}%`;
  return (
    <span className={`text-xs font-medium ${up ? "text-emerald-700" : "text-rose-700"}`}>
      {text} vs prev
    </span>
  );
}

function normalizeWaPhone(raw?: string | null): string {
  const digits = String(raw ?? "").replace(/\D/g, "");
  if (digits.startsWith("03") && digits.length === 11) return `92${digits.slice(1)}`;
  if (digits.startsWith("923") && digits.length === 12) return digits;
  return digits;
}

export function OwnerPackClient({ initialPack, hotelName, hotelWhatsapp }: Props) {
  const [pack, setPack] = useState<OwnerPack>(initialPack);
  const [month, setMonth] = useState(initialPack.month);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  // Tax config editor
  const [taxOpen, setTaxOpen] = useState(false);
  const [taxForm, setTaxForm] = useState<TaxConfig>(initialPack.taxConfig);
  const [savingTax, setSavingTax] = useState(false);
  const [taxMsg, setTaxMsg] = useState("");

  // Drill-down state
  const [drillTitle, setDrillTitle] = useState<string | null>(null);
  const [drillFolioIds, setDrillFolioIds] = useState<string[]>([]);

  // WhatsApp human-approved summary modal
  const [waOpen, setWaOpen] = useState(false);
  const [waText, setWaText] = useState("");

  async function loadMonth(nextMonth: string) {
    setMonth(nextMonth);
    setLoading(true);
    setError("");
    setDrillTitle(null);
    try {
      const res = await fetch(`/api/reports/owner-pack?month=${encodeURIComponent(nextMonth)}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to load Owner Pack.");
      setPack(data.pack);
      setTaxForm(data.pack.taxConfig);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load Owner Pack.");
    } finally {
      setLoading(false);
    }
  }

  async function saveTaxSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavingTax(true);
    setTaxMsg("");
    try {
      const res = await fetch("/api/hotel/tax-settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(taxForm),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not save tax settings.");
      setTaxMsg("Tax settings saved. Reloading pack...");
      await loadMonth(month);
      setTaxOpen(false);
    } catch (e) {
      setTaxMsg(e instanceof Error ? e.message : "Error saving settings.");
    } finally {
      setSavingTax(false);
    }
  }

  function openDrilldown(title: string, folioIds: string[]) {
    setDrillTitle(title);
    setDrillFolioIds(folioIds);
  }

  function openWhatsAppModal() {
    setWaText(buildOwnerSummaryWhatsApp(pack, hotelName));
    setWaOpen(true);
  }

  const drillFolios = pack.folios.filter((f) => drillFolioIds.includes(f.id));
  const totalDuesPaisa = pack.duesAging.reduce((s, d) => s + d.balancePaisa, 0);
  const totalCommPaisa = pack.commissions.byChannel.reduce((s, c) => s + c.commissionPaisa, 0);
  const tieOk = pack.reconciliation.revenueTiesOut && pack.reconciliation.paymentsTieOut;
  const waPhone = normalizeWaPhone(hotelWhatsapp);
  const waHref = `https://wa.me/${waPhone}?text=${encodeURIComponent(waText)}`;

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Monthly Owner &amp; Accountant Pack</h1>
          <p className="text-sm text-slate-600">
            {hotelName} · Asia/Karachi dates · Compared against {pack.prevMonth}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="month"
            value={month}
            onChange={(e) => e.target.value && loadMonth(e.target.value)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-800"
            aria-label="Select month"
          />
          <a
            href={`/api/reports/owner-pack?month=${encodeURIComponent(month)}&output=excel`}
            className="rounded-lg bg-emerald-700 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-800"
          >
            Export Excel (.xls)
          </a>
          <a
            href={`/api/reports/owner-pack?month=${encodeURIComponent(month)}&output=print`}
            target="_blank"
            rel="noreferrer"
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"
          >
            Print / PDF Pack
          </a>
          <button
            type="button"
            onClick={openWhatsAppModal}
            className="rounded-lg bg-slate-900 px-3 py-2 text-sm font-semibold text-white hover:bg-slate-800"
          >
            WhatsApp Summary
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      {loading && (
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-600">
          Calculating {month} figures...
        </div>
      )}

      {/* Reconciliation Guarantee Banner */}
      <div
        className={`rounded-xl border p-4 text-sm ${
          tieOk
            ? "border-emerald-200 bg-emerald-50 text-emerald-900"
            : "border-rose-300 bg-rose-50 text-rose-900"
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <strong>Reconciliation Guarantee:</strong>{" "}
            {tieOk
              ? "All report totals reconcile exactly to raw folio charges and payments."
              : "Mismatch detected — review flagged records below."}
          </div>
          <div className="text-xs font-medium">
            Charges tie-out: {pack.reconciliation.revenueTiesOut ? "PASS" : "FAIL"} (
            {money(pack.reconciliation.folioChargesSumPaisa)}) · Payments tie-out:{" "}
            {pack.reconciliation.paymentsTieOut ? "PASS" : "FAIL"} (
            {money(pack.reconciliation.folioPaymentsSumPaisa)}) · Negative-balance folios:{" "}
            {pack.reconciliation.negativeBalanceFolios.length} · Orphans:{" "}
            {pack.reconciliation.orphanCount}
          </div>
        </div>
        {pack.reconciliation.negativeBalanceFolios.length > 0 && (
          <div className="mt-2 text-xs">
            Negative balance folios:{" "}
            {pack.reconciliation.negativeBalanceFolios
              .map((f) => `${f.guestName} (${money(f.balancePaisa)})`)
              .join(", ")}
          </div>
        )}
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-semibold uppercase text-slate-500">Total Revenue</div>
          <div className="mt-1 text-2xl font-bold text-slate-900">
            {money(pack.kpis.totalRevenuePaisa)}
          </div>
          <div className="mt-1 flex items-center justify-between text-xs text-slate-600">
            <span>
              Room {money(pack.kpis.roomRevenuePaisa)} · Extras {money(pack.kpis.extrasRevenuePaisa)}
            </span>
          </div>
          <div className="mt-1">{deltaBadge(pack.kpis.totalRevenuePaisa, pack.prevKpis.totalRevenuePaisa, true)}</div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-semibold uppercase text-slate-500">Net Collections</div>
          <div className="mt-1 text-2xl font-bold text-slate-900">
            {money(pack.kpis.collectedNetPaisa)}
          </div>
          <div className="mt-1 text-xs text-slate-600">
            Discounts {money(pack.kpis.discountsPaisa)} · Refunds {money(pack.kpis.refundsPaisa)}
          </div>
          <div className="mt-1">{deltaBadge(pack.kpis.collectedNetPaisa, pack.prevKpis.collectedNetPaisa, true)}</div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-semibold uppercase text-slate-500">Occupancy &amp; Nights</div>
          <div className="mt-1 text-2xl font-bold text-slate-900">
            {pack.kpis.occupancyPct.toFixed(1)}%
          </div>
          <div className="mt-1 text-xs text-slate-600">
            {pack.kpis.roomNightsSold} nights sold · Avg stay {pack.kpis.avgStayNights.toFixed(1)}n
          </div>
          <div className="mt-1">{deltaBadge(pack.kpis.occupancyPct, pack.prevKpis.occupancyPct)}</div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-semibold uppercase text-slate-500">ADR / RevPAR</div>
          <div className="mt-1 text-2xl font-bold text-slate-900">
            {money(pack.kpis.adrPaisa)}
          </div>
          <div className="mt-1 text-xs text-slate-600">
            RevPAR {money(pack.kpis.revparPaisa)} · Cancellations {pack.kpis.cancellationsCount}
          </div>
          <div className="mt-1">{deltaBadge(pack.kpis.adrPaisa, pack.prevKpis.adrPaisa, true)}</div>
        </div>
      </div>

      {/* Breakdowns Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Source Breakdown */}
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-base font-semibold text-slate-900">Revenue by Booking Source</h2>
          <p className="mb-3 text-xs text-slate-500">Click any row to drill down into folios.</p>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2">Source</th>
                  <th className="py-2 text-right">Bookings</th>
                  <th className="py-2 text-right">Revenue</th>
                </tr>
              </thead>
              <tbody>
                {pack.bySource.map((s) => (
                  <tr
                    key={s.source}
                    onClick={() => openDrilldown(`Source: ${s.source}`, s.folioIds)}
                    className="cursor-pointer border-b border-slate-100 hover:bg-slate-50"
                  >
                    <td className="py-2 font-medium text-slate-800">{s.source}</td>
                    <td className="py-2 text-right text-slate-600">{s.bookings}</td>
                    <td className="py-2 text-right font-semibold text-slate-900">
                      {money(s.revenuePaisa)}
                    </td>
                  </tr>
                ))}
                {pack.bySource.length === 0 && (
                  <tr>
                    <td colSpan={3} className="py-4 text-center text-xs text-slate-500">
                      No active bookings in {pack.month}.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Payment Method Breakdown */}
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-base font-semibold text-slate-900">Collections by Payment Method</h2>
          <p className="mb-3 text-xs text-slate-500">Click any method to inspect contributing folios.</p>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2">Method</th>
                  <th className="py-2 text-right">Collected</th>
                  <th className="py-2 text-right">Refunded</th>
                  <th className="py-2 text-right">Net</th>
                </tr>
              </thead>
              <tbody>
                {pack.byMethod.map((m) => (
                  <tr
                    key={m.method}
                    onClick={() => openDrilldown(`Payment Method: ${m.method}`, m.folioIds)}
                    className="cursor-pointer border-b border-slate-100 hover:bg-slate-50"
                  >
                    <td className="py-2 font-medium text-slate-800">{m.method}</td>
                    <td className="py-2 text-right text-slate-600">{money(m.collectedPaisa)}</td>
                    <td className="py-2 text-right text-rose-700">{money(m.refundedPaisa)}</td>
                    <td className="py-2 text-right font-semibold text-slate-900">
                      {money(m.netPaisa)}
                    </td>
                  </tr>
                ))}
                {pack.byMethod.length === 0 && (
                  <tr>
                    <td colSpan={4} className="py-4 text-center text-xs text-slate-500">
                      No payments recorded in {pack.month}.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Tax View + Commissions */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Tax View */}
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Tax Split ({pack.taxConfig.taxLabel})
              </h2>
              <p className="text-xs text-slate-500">
                Configured hotel rates: Cash {pack.taxConfig.cashRatePct}% · Digital{" "}
                {pack.taxConfig.digitalRatePct}%. Not an official FBR/PRA filing.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setTaxOpen(!taxOpen)}
              className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              {taxOpen ? "Close" : "Configure Rates"}
            </button>
          </div>

          {taxOpen && (
            <form onSubmit={saveTaxSettings} className="mt-3 space-y-3 rounded-lg bg-slate-50 p-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700">Tax Label</label>
                <input
                  type="text"
                  value={taxForm.taxLabel}
                  onChange={(e) => setTaxForm({ ...taxForm, taxLabel: e.target.value })}
                  className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-medium text-slate-700">Cash Rate (%)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="100"
                    value={taxForm.cashRatePct}
                    onChange={(e) => setTaxForm({ ...taxForm, cashRatePct: Number(e.target.value) })}
                    className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700">Digital Rate (%)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="100"
                    value={taxForm.digitalRatePct}
                    onChange={(e) =>
                      setTaxForm({ ...taxForm, digitalRatePct: Number(e.target.value) })
                    }
                    className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700">Direct Saved Est (%)</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="100"
                    value={taxForm.directSavedEstimatePct}
                    onChange={(e) =>
                      setTaxForm({
                        ...taxForm,
                        directSavedEstimatePct: Number(e.target.value),
                      })
                    }
                    className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
                  />
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={savingTax}
                  className="rounded bg-slate-900 px-3 py-1.5 font-semibold text-white hover:bg-slate-800"
                >
                  {savingTax ? "Saving..." : "Save Tax Config"}
                </button>
                {taxMsg && <span className="text-slate-600">{taxMsg}</span>}
              </div>
            </form>
          )}

          <table className="mt-3 w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500">
                <th className="py-2">Payment Class</th>
                <th className="py-2 text-right">Collections</th>
                <th className="py-2 text-right">Rate</th>
                <th className="py-2 text-right">Est. Tax</th>
              </tr>
            </thead>
            <tbody>
              <tr className="border-b border-slate-100">
                <td className="py-2 font-medium">Cash</td>
                <td className="py-2 text-right">{money(pack.taxSplit.cashCollectionsPaisa)}</td>
                <td className="py-2 text-right">{pack.taxSplit.cashTaxRatePct}%</td>
                <td className="py-2 text-right font-semibold">{money(pack.taxSplit.cashTaxPaisa)}</td>
              </tr>
              <tr className="border-b border-slate-100">
                <td className="py-2 font-medium">Digital (Card / Wallets / Bank)</td>
                <td className="py-2 text-right">{money(pack.taxSplit.digitalCollectionsPaisa)}</td>
                <td className="py-2 text-right">{pack.taxSplit.digitalTaxRatePct}%</td>
                <td className="py-2 text-right font-semibold">
                  {money(pack.taxSplit.digitalTaxPaisa)}
                </td>
              </tr>
              <tr>
                <td className="py-2 font-semibold">Total Estimated Tax</td>
                <td className="py-2 text-right">
                  {money(pack.taxSplit.cashCollectionsPaisa + pack.taxSplit.digitalCollectionsPaisa)}
                </td>
                <td className="py-2 text-right">—</td>
                <td className="py-2 text-right font-bold">{money(pack.taxSplit.totalTaxPaisa)}</td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Commissions */}
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-base font-semibold text-slate-900">OTA Commissions &amp; Direct Share</h2>
          <p className="mb-3 text-xs text-slate-500">
            Total Commission Payable: <strong>{money(totalCommPaisa)}</strong> · Direct Revenue:{" "}
            <strong>{money(pack.commissions.directRevenuePaisa)}</strong>
          </p>
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500">
                <th className="py-2">Channel</th>
                <th className="py-2 text-right">Bookings</th>
                <th className="py-2 text-right">Gross</th>
                <th className="py-2 text-right">Commission</th>
              </tr>
            </thead>
            <tbody>
              {pack.commissions.byChannel.map((c) => (
                <tr key={c.channel} className="border-b border-slate-100">
                  <td className="py-2 font-medium">{c.channel}</td>
                  <td className="py-2 text-right">{c.bookings}</td>
                  <td className="py-2 text-right">{money(c.grossPaisa)}</td>
                  <td className="py-2 text-right font-semibold text-rose-700">
                    {money(c.commissionPaisa)}
                  </td>
                </tr>
              ))}
              {pack.commissions.byChannel.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-3 text-center text-xs text-slate-500">
                    No OTA bookings in {pack.month}.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          <div className="mt-3 rounded-lg bg-slate-50 p-2.5 text-xs text-slate-700">
            Estimated commission saved on direct bookings (using configured{" "}
            {pack.taxConfig.directSavedEstimatePct}%):{" "}
            <strong>{money(pack.commissions.estimatedSavedPaisa)}</strong>
          </div>
        </div>
      </div>

      {/* Outstanding Dues Aging + Discounts/Refunds */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-base font-semibold text-slate-900">Outstanding Dues Aging</h2>
          <p className="mb-3 text-xs text-slate-500">
            Total Dues: <strong>{money(totalDuesPaisa)}</strong> · Guest folios only (BTC / city
            ledger is not yet implemented). Click a bucket to drill down.
          </p>
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500">
                <th className="py-2">Bucket</th>
                <th className="py-2 text-right">Folios</th>
                <th className="py-2 text-right">Balance</th>
              </tr>
            </thead>
            <tbody>
              {pack.duesAging.map((d) => (
                <tr
                  key={d.bucket}
                  onClick={() => openDrilldown(`Dues Aging: ${d.bucket}`, d.folioIds)}
                  className="cursor-pointer border-b border-slate-100 hover:bg-slate-50"
                >
                  <td className="py-2 font-medium">{d.bucket}</td>
                  <td className="py-2 text-right">{d.count}</td>
                  <td className="py-2 text-right font-semibold text-amber-800">
                    {money(d.balancePaisa)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-base font-semibold text-slate-900">Discounts &amp; Refunds</h2>
          <p className="mb-3 text-xs text-slate-500">
            Discounts: <strong>{pack.discounts.length}</strong> ({money(pack.kpis.discountsPaisa)}) ·
            Refunds: <strong>{pack.refunds.length}</strong> ({money(pack.kpis.refundsPaisa)})
          </p>
          <div className="max-h-56 space-y-2 overflow-y-auto text-xs">
            {pack.discounts.map((d, idx) => (
              <div
                key={`d-${idx}`}
                className="flex items-center justify-between rounded border border-slate-100 bg-slate-50 px-3 py-2"
              >
                <span>
                  <strong>Discount:</strong> {d.guestName} (Rm {d.roomNumber}) — {d.label}
                </span>
                <span className="font-semibold text-slate-800">{money(d.amountPaisa)}</span>
              </div>
            ))}
            {pack.refunds.map((r, idx) => (
              <div
                key={`r-${idx}`}
                className="flex items-center justify-between rounded border border-rose-100 bg-rose-50 px-3 py-2"
              >
                <span>
                  <strong>Refund ({r.method}):</strong> {r.guestName} (Rm {r.roomNumber}) —{" "}
                  {r.reference}
                </span>
                <span className="font-semibold text-rose-800">{money(r.amountPaisa)}</span>
              </div>
            ))}
            {pack.discounts.length === 0 && pack.refunds.length === 0 && (
              <div className="py-4 text-center text-slate-500">
                No discounts or refunds in {pack.month}.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Folio Drill-down Drawer/Panel */}
      {drillTitle && (
        <div className="rounded-xl border border-slate-300 bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <h3 className="text-base font-semibold text-slate-900">
              Folio Drill-Down — {drillTitle} ({drillFolios.length})
            </h3>
            <button
              type="button"
              onClick={() => setDrillTitle(null)}
              className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Close
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2">Guest</th>
                  <th className="py-2">Room</th>
                  <th className="py-2">Source</th>
                  <th className="py-2">Dates</th>
                  <th className="py-2 text-right">Charges</th>
                  <th className="py-2 text-right">Paid</th>
                  <th className="py-2 text-right">Balance</th>
                </tr>
              </thead>
              <tbody>
                {drillFolios.map((f) => (
                  <tr key={f.id} className="border-b border-slate-100">
                    <td className="py-2 font-medium text-slate-900">{f.guestName}</td>
                    <td className="py-2">{f.roomNumber}</td>
                    <td className="py-2">{f.source}</td>
                    <td className="py-2">
                      {f.checkIn} → {f.checkOut}
                    </td>
                    <td className="py-2 text-right">{money(f.chargesPaisa)}</td>
                    <td className="py-2 text-right">{money(f.paidPaisa)}</td>
                    <td className="py-2 text-right font-semibold">{money(f.balancePaisa)}</td>
                  </tr>
                ))}
                {drillFolios.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-4 text-center text-slate-500">
                      No matching folios.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Human-approved WhatsApp Summary Modal */}
      {waOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-xl bg-white p-5 shadow-xl">
            <h3 className="text-base font-semibold text-slate-900">
              Review WhatsApp Owner Summary
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Edit if needed, then tap Send on WhatsApp. Nothing is sent automatically.
            </p>
            <textarea
              rows={9}
              value={waText}
              onChange={(e) => setWaText(e.target.value)}
              className="mt-3 w-full rounded-lg border border-slate-300 p-3 font-mono text-xs text-slate-800"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setWaOpen(false)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700"
              >
                Cancel
              </button>
              <a
                href={waHref}
                target="_blank"
                rel="noreferrer"
                className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800"
              >
                Send on WhatsApp
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
