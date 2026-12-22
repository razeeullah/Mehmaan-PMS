"use client";

import { useState } from "react";
import { money } from "@/lib/core";
import type { TaxInvoice } from "@/lib/db";
import type { TaxProfileConfig } from "@/lib/tax-invoicing";

type PackData = {
  month: string;
  config: TaxProfileConfig;
  summary: {
    invoiceCount: number;
    creditNoteCount: number;
    netTaxableSalesPaisa: number;
    cashTaxablePaisa: number;
    cashTaxPaisa: number;
    digitalTaxablePaisa: number;
    digitalTaxPaisa: number;
    bedTaxPaisa: number;
    totalTaxCollectedPaisa: number;
    grandTotalPaisa: number;
  };
  invoices: TaxInvoice[];
  creditNotes: TaxInvoice[];
  unsubmittedOrRejected: TaxInvoice[];
};

type ResOption = {
  id: string;
  guestName: string;
  roomNumber: string;
  checkIn: string;
  checkOut: string;
};

export function TaxInvoicesClient({
  initialPack,
  reservations,
  hotelName,
  userRole,
}: {
  initialPack: PackData;
  reservations: ResOption[];
  hotelName: string;
  userRole: string;
}) {
  const [pack, setPack] = useState<PackData>(initialPack);
  const [cfg, setCfg] = useState<TaxProfileConfig>(initialPack.config);
  const [month, setMonth] = useState(initialPack.month);
  const [cfgOpen, setCfgOpen] = useState(false);

  const [resId, setResId] = useState(reservations[0]?.id || "");
  const [payMethod, setPayMethod] = useState("Cash");
  const [buyerNtn, setBuyerNtn] = useState("");
  const [simOffline, setSimOffline] = useState(false);

  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  async function reload(nextMonth = month) {
    const res = await fetch(`/api/tax-invoices?month=${encodeURIComponent(nextMonth)}`);
    const data = await res.json();
    if (res.ok && data.pack) {
      setPack(data.pack);
      setCfg(data.pack.config);
    }
  }

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr("");
    setMsg("");
    const res = await fetch("/api/tax-invoices", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "save_tax_profile", ...cfg }),
    });
    const data = await res.json();
    if (!res.ok) setErr(data.error || "Failed to save tax profile.");
    else {
      setMsg("Tax profile saved.");
      setCfgOpen(false);
      await reload();
    }
    setBusy(false);
  }

  async function issueInvoice(e: React.FormEvent) {
    e.preventDefault();
    if (!resId) return;
    setBusy(true);
    setErr("");
    setMsg("");
    const res = await fetch("/api/tax-invoices", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "issue",
        reservationId: resId,
        paymentMethod: payMethod,
        buyerNtn,
        simulateOffline: simOffline,
      }),
    });
    const data = await res.json();
    if (!res.ok) setErr(data.error || "Could not issue invoice.");
    else {
      setMsg(`Issued ${data.invoice.invoiceNumber} (${data.invoice.authorityStatus})`);
      setBuyerNtn("");
      await reload();
    }
    setBusy(false);
  }

  async function voidInvoice(inv: TaxInvoice) {
    const reason = window.prompt(`Reason for voiding ${inv.invoiceNumber} via Credit Note:`);
    if (!reason) return;
    setBusy(true);
    setErr("");
    const res = await fetch("/api/tax-invoices", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "credit_note", invoiceId: inv.id, reason }),
    });
    const data = await res.json();
    if (!res.ok) setErr(data.error || "Void failed.");
    else {
      setMsg(`Credit note ${data.creditNote.invoiceNumber} issued.`);
      await reload();
    }
    setBusy(false);
  }

  async function retryInvoice(inv: TaxInvoice) {
    const fixedNtn = inv.authorityStatus === "rejected" ? window.prompt("Update Buyer NTN before retry (or leave blank):", "") ?? "" : undefined;
    setBusy(true);
    setErr("");
    const res = await fetch("/api/tax-invoices", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "retry", invoiceId: inv.id, buyerNtn: fixedNtn }),
    });
    const data = await res.json();
    if (!res.ok) setErr(data.error || "Retry failed.");
    else {
      setMsg(`Retried ${inv.invoiceNumber} → ${data.invoice.authorityStatus}`);
      await reload();
    }
    setBusy(false);
  }

  const canEditConfig = ["OWNER", "MANAGER", "ACCOUNTANT"].includes(userRole);
  const canVoid = ["OWNER", "MANAGER"].includes(userRole);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Tax-Ready Invoicing &amp; E-Invoicing Adapters</h1>
          <p className="text-xs text-slate-600">
            {hotelName} · Province: <strong>{pack.config.province}</strong> · Authority:{" "}
            <strong>{pack.config.authority}</strong> (
            {pack.config.adapterEnabled ? `${pack.config.adapterMode} mode` : "Adapter disabled — local tax invoices only"})
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="month"
            value={month}
            onChange={(e) => {
              setMonth(e.target.value);
              reload(e.target.value);
            }}
            className="rounded border px-2 py-1.5 text-xs"
          />
          <a href={`/api/tax-invoices?month=${month}&output=excel`} className="rounded bg-emerald-700 px-3 py-2 text-xs font-bold text-white">
            Tax Pack Excel
          </a>
          <a href={`/api/tax-invoices?month=${month}&output=print`} target="_blank" rel="noreferrer" className="rounded border px-3 py-2 text-xs font-bold">
            Tax Pack PDF
          </a>
          {canEditConfig && (
            <button type="button" onClick={() => setCfgOpen(!cfgOpen)} className="rounded bg-slate-900 px-3 py-2 text-xs font-bold text-white">
              {cfgOpen ? "Close Tax Setup" : "Tax & Adapter Setup"}
            </button>
          )}
        </div>
      </div>

      {err && <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-800">{err}</div>}
      {msg && <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-900">{msg}</div>}

      {/* Config Form */}
      {cfgOpen && canEditConfig && (
        <form onSubmit={saveProfile} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 text-xs">
          <h2 className="text-sm font-bold">Province, Authority &amp; Rates (Owner / Accountant Configured)</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <label className="font-semibold">Province
              <select value={cfg.province} onChange={(e) => setCfg({ ...cfg, province: e.target.value })} className="mt-1 w-full rounded border px-2 py-1.5">
                <option value="Punjab">Punjab</option>
                <option value="Sindh">Sindh</option>
                <option value="KP">Khyber Pakhtunkhwa</option>
                <option value="Balochistan">Balochistan</option>
                <option value="ICT">Islamabad (ICT)</option>
                <option value="GB">Gilgit-Baltistan</option>
                <option value="AJK">AJK</option>
              </select>
            </label>
            <label className="font-semibold">Authority Adapter
              <select value={cfg.authority} onChange={(e) => setCfg({ ...cfg, authority: e.target.value as TaxProfileConfig["authority"] })} className="mt-1 w-full rounded border px-2 py-1.5">
                <option value="none">None (Local Only)</option>
                <option value="PRA">PRA (e-IMS)</option>
                <option value="FBR">FBR / PRAL</option>
                <option value="SRB">SRB</option>
                <option value="KPRA">KPRA</option>
                <option value="BRA">BRA</option>
              </select>
            </label>
            <label className="font-semibold">NTN (Placeholder)
              <input value={cfg.ntn} onChange={(e) => setCfg({ ...cfg, ntn: e.target.value })} className="mt-1 w-full rounded border px-2 py-1.5" />
            </label>
            <label className="font-semibold">STRN / POS ID
              <input value={cfg.strn} onChange={(e) => setCfg({ ...cfg, strn: e.target.value })} className="mt-1 w-full rounded border px-2 py-1.5" />
            </label>
            <label className="font-semibold">Cash Room Tax %
              <input type="number" step="0.1" value={cfg.cashRatePct} onChange={(e) => setCfg({ ...cfg, cashRatePct: Number(e.target.value) })} className="mt-1 w-full rounded border px-2 py-1.5" />
            </label>
            <label className="font-semibold">Digital Room Tax %
              <input type="number" step="0.1" value={cfg.digitalRatePct} onChange={(e) => setCfg({ ...cfg, digitalRatePct: Number(e.target.value) })} className="mt-1 w-full rounded border px-2 py-1.5" />
            </label>
            <label className="font-semibold">Food Tax %
              <input type="number" step="0.1" value={cfg.foodRatePct} onChange={(e) => setCfg({ ...cfg, foodRatePct: Number(e.target.value) })} className="mt-1 w-full rounded border px-2 py-1.5" />
            </label>
            <label className="font-semibold">Bed Tax Mode
              <select value={cfg.bedTaxMode} onChange={(e) => setCfg({ ...cfg, bedTaxMode: e.target.value as TaxProfileConfig["bedTaxMode"] })} className="mt-1 w-full rounded border px-2 py-1.5">
                <option value="none">None</option>
                <option value="percent">% of Room</option>
                <option value="per_night_pkr">PKR / Night</option>
              </select>
            </label>
            <label className="font-semibold">Bed Tax Value
              <input type="number" step="0.1" value={cfg.bedTaxValue} onChange={(e) => setCfg({ ...cfg, bedTaxValue: Number(e.target.value) })} className="mt-1 w-full rounded border px-2 py-1.5" />
            </label>
            <label className="font-semibold">Invoice Prefix
              <input value={cfg.invoicePrefix} onChange={(e) => setCfg({ ...cfg, invoicePrefix: e.target.value })} className="mt-1 w-full rounded border px-2 py-1.5" />
            </label>
            <label className="flex items-center gap-2 pt-5 font-semibold">
              <input type="checkbox" checked={cfg.adapterEnabled} onChange={(e) => setCfg({ ...cfg, adapterEnabled: e.target.checked })} />
              Enable E-Invoicing Adapter
            </label>
            <label className="font-semibold">Adapter Mode
              <select value={cfg.adapterMode} onChange={(e) => setCfg({ ...cfg, adapterMode: e.target.value as "sandbox" | "production" })} className="mt-1 w-full rounded border px-2 py-1.5">
                <option value="sandbox">Sandbox</option>
                <option value="production">Production (Requires secrets)</option>
              </select>
            </label>
          </div>
          <button type="submit" disabled={busy} className="rounded bg-slate-900 px-4 py-2 font-bold text-white">
            Save Tax Configuration
          </button>
        </form>
      )}

      {/* Issue Tax Invoice */}
      <form onSubmit={issueInvoice} className="flex flex-wrap items-end gap-2 rounded-xl border border-slate-200 bg-white p-4 text-xs">
        <label className="font-semibold">Reservation
          <select value={resId} onChange={(e) => setResId(e.target.value)} className="mt-1 block rounded border px-2 py-1.5">
            {reservations.map((r) => (
              <option key={r.id} value={r.id}>
                Rm {r.roomNumber} · {r.guestName} ({r.checkIn}→{r.checkOut})
              </option>
            ))}
          </select>
        </label>
        <label className="font-semibold">Payment Method
          <select value={payMethod} onChange={(e) => setPayMethod(e.target.value)} className="mt-1 block rounded border px-2 py-1.5">
            <option value="Cash">Cash</option>
            <option value="JazzCash">JazzCash (Digital)</option>
            <option value="Easypaisa">Easypaisa (Digital)</option>
            <option value="Card">Card (Digital)</option>
            <option value="Bank transfer">Bank / Raast (Digital)</option>
          </select>
        </label>
        <label className="font-semibold">Buyer NTN (optional)
          <input value={buyerNtn} onChange={(e) => setBuyerNtn(e.target.value)} placeholder="Optional / REJECT test" className="mt-1 block w-36 rounded border px-2 py-1.5" />
        </label>
        <label className="flex items-center gap-1.5 pb-2 font-semibold">
          <input type="checkbox" checked={simOffline} onChange={(e) => setSimOffline(e.target.checked)} />
          Simulate Offline
        </label>
        <button type="submit" disabled={busy || !resId} className="rounded bg-slate-900 px-4 py-2 font-bold text-white">
          Issue Tax Invoice
        </button>
      </form>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border bg-white p-4"><div className="text-xs text-slate-500">Net Taxable</div><div className="text-lg font-bold">{money(pack.summary.netTaxableSalesPaisa)}</div></div>
        <div className="rounded-xl border bg-white p-4"><div className="text-xs text-slate-500">Cash Tax</div><div className="text-lg font-bold">{money(pack.summary.cashTaxPaisa)}</div></div>
        <div className="rounded-xl border bg-white p-4"><div className="text-xs text-slate-500">Digital Tax</div><div className="text-lg font-bold">{money(pack.summary.digitalTaxPaisa)}</div></div>
        <div className="rounded-xl border bg-white p-4"><div className="text-xs text-slate-500">Queued / Rejected</div><div className="text-lg font-bold text-rose-700">{pack.unsubmittedOrRejected.length}</div></div>
      </div>

      {/* Invoice Register */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="mb-3 text-sm font-bold text-slate-900">
          Invoice &amp; Credit Note Register ({pack.invoices.length + pack.creditNotes.length})
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b text-slate-500">
                <th className="py-2">Number</th>
                <th className="py-2">Guest</th>
                <th className="py-2">Method</th>
                <th className="py-2 text-right">Tax</th>
                <th className="py-2 text-right">Total</th>
                <th className="py-2">Authority Status</th>
                <th className="py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {[...pack.invoices, ...pack.creditNotes].map((inv) => (
                <tr key={inv.id} className="border-b">
                  <td className="py-2 font-bold">{inv.invoiceNumber}</td>
                  <td className="py-2">{inv.guestName}</td>
                  <td className="py-2">{inv.paymentMethod} ({inv.paymentClass})</td>
                  <td className="py-2 text-right">{money(inv.totalTaxPaisa)}</td>
                  <td className="py-2 text-right font-semibold">{money(inv.totalPaisa)}</td>
                  <td className="py-2">{inv.authority}: <strong>{inv.authorityStatus}</strong></td>
                  <td className="py-2 text-right space-x-2">
                    <a href={`/api/tax-invoices/${inv.id}/print`} target="_blank" rel="noreferrer" className="underline">PDF</a>
                    {["queued", "rejected"].includes(inv.authorityStatus) && (
                      <button type="button" onClick={() => retryInvoice(inv)} className="font-bold text-amber-800 underline">Retry</button>
                    )}
                    {inv.kind === "invoice" && canVoid && (
                      <button type="button" onClick={() => voidInvoice(inv)} className="font-bold text-rose-700 underline">Void (CN)</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
