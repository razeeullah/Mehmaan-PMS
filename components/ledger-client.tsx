"use client";

import { useState } from "react";
import { money } from "@/lib/core";
import type { AgentCommission, CorporateAccount, LedgerInvoice } from "@/lib/db";

type Props = {
  initialAccounts: CorporateAccount[];
  initialInvoices: LedgerInvoice[];
  initialCommissions: AgentCommission[];
  initialSummary: {
    totalOpenPaisa: number;
    overdueCount: number;
    aging: { bucket: string; balancePaisa: number }[];
    reconciles: boolean;
  };
  reservations: { id: string; guestName: string; checkIn: string; checkOut: string }[];
  userRole: string;
};

export function LedgerClient({
  initialAccounts,
  initialInvoices,
  initialCommissions,
  initialSummary,
  reservations,
  userRole,
}: Props) {
  const [accounts, setAccounts] = useState(initialAccounts);
  const [invoices, setInvoices] = useState(initialInvoices);
  const [commissions, setCommissions] = useState(initialCommissions);
  const [summary, setSummary] = useState(initialSummary);

  const [accKind, setAccKind] = useState<"corporate" | "agent">("corporate");
  const [accName, setAccName] = useState("");
  const [creditRs, setCreditRs] = useState(100000);
  const [commPct, setCommPct] = useState(10);

  const [btcAccId, setBtcAccId] = useState(initialAccounts[0]?.id || "");
  const [btcResId, setBtcResId] = useState(reservations[0]?.id || "");
  const [btcAmountRs, setBtcAmountRs] = useState(5000);
  const [btcDue, setBtcDue] = useState("2027-01-31");
  const [btcOverride, setBtcOverride] = useState("");

  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  async function refresh() {
    const res = await fetch("/api/ledger");
    const data = await res.json();
    if (res.ok) {
      setAccounts(data.accounts);
      setInvoices(data.invoices);
      setCommissions(data.commissions);
      setSummary(data.summary);
    }
  }

  async function postLedger(payload: Record<string, unknown>, okMsg: string) {
    setErr("");
    setMsg("");
    const res = await fetch("/api/ledger", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) setErr(data.error || "Failed.");
    else {
      setMsg(okMsg);
      await refresh();
    }
  }

  const canFinance = ["OWNER", "MANAGER", "ACCOUNTANT"].includes(userRole);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-white p-5">
        <div>
          <h1 className="text-xl font-bold text-slate-900">BTC City Ledger &amp; Travel-Agent Commissions</h1>
          <p className="text-xs text-slate-600">
            Open BTC: <strong>{money(summary.totalOpenPaisa)}</strong> · Overdue: <strong>{summary.overdueCount}</strong> ·{" "}
            Reconciliation: <strong>{summary.reconciles ? "PASS" : "MISMATCH"}</strong>
          </p>
        </div>
        <div className="flex gap-2">
          <a href="/api/ledger?output=excel" className="rounded bg-emerald-700 px-3 py-2 text-xs font-bold text-white">Statement Excel</a>
          <a href="/api/ledger?output=print" target="_blank" rel="noreferrer" className="rounded border px-3 py-2 text-xs font-bold">Statement PDF</a>
        </div>
      </div>

      {err && <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-800">{err}</div>}
      {msg && <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-900">{msg}</div>}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {summary.aging.map((a) => (
          <div key={a.bucket} className="rounded-xl border bg-white p-4">
            <div className="text-xs text-slate-500">{a.bucket}</div>
            <div className="text-lg font-bold">{money(a.balancePaisa)}</div>
          </div>
        ))}
      </div>

      {canFinance && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            postLedger({ action: "create_account", kind: accKind, name: accName, creditLimitRs: creditRs, commissionPct: commPct }, "Account added.").then(() => setAccName(""));
          }}
          className="flex flex-wrap items-end gap-2 rounded-xl border bg-white p-4 text-xs"
        >
          <select value={accKind} onChange={(e) => setAccKind(e.target.value as "corporate" | "agent")} className="rounded border px-2 py-1.5">
            <option value="corporate">Corporate (BTC)</option>
            <option value="agent">Travel Agent</option>
          </select>
          <input required value={accName} onChange={(e) => setAccName(e.target.value)} placeholder="Company / Agent Name" className="rounded border px-2 py-1.5" />
          <input type="number" value={creditRs} onChange={(e) => setCreditRs(Number(e.target.value))} placeholder="Credit Limit PKR" className="w-32 rounded border px-2 py-1.5" />
          <input type="number" step="0.5" value={commPct} onChange={(e) => setCommPct(Number(e.target.value))} placeholder="Comm %" className="w-20 rounded border px-2 py-1.5" />
          <button type="submit" className="rounded bg-slate-900 px-3 py-1.5 font-bold text-white">Add Account</button>
        </form>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          postLedger({ action: "bill_btc", accountId: btcAccId, reservationId: btcResId || undefined, amountRs: btcAmountRs, dueDate: btcDue, overrideReason: btcOverride }, "BTC invoice billed.");
        }}
        className="flex flex-wrap items-end gap-2 rounded-xl border bg-white p-4 text-xs"
      >
        <select value={btcAccId} onChange={(e) => setBtcAccId(e.target.value)} className="rounded border px-2 py-1.5">
          {accounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.kind})</option>)}
        </select>
        <select value={btcResId} onChange={(e) => setBtcResId(e.target.value)} className="rounded border px-2 py-1.5">
          <option value="">Standalone BTC</option>
          {reservations.map((r) => <option key={r.id} value={r.id}>{r.guestName} ({r.checkIn})</option>)}
        </select>
        <input type="number" min={1} value={btcAmountRs} onChange={(e) => setBtcAmountRs(Number(e.target.value))} className="w-28 rounded border px-2 py-1.5" />
        <input type="date" value={btcDue} onChange={(e) => setBtcDue(e.target.value)} className="rounded border px-2 py-1.5" />
        <input value={btcOverride} onChange={(e) => setBtcOverride(e.target.value)} placeholder="Credit override reason" className="rounded border px-2 py-1.5" />
        <button type="submit" className="rounded bg-slate-900 px-3 py-1.5 font-bold text-white">Bill to Company (BTC)</button>
      </form>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border bg-white p-4 text-xs">
          <h2 className="mb-2 text-sm font-bold">BTC Invoices ({invoices.length})</h2>
          {invoices.map((i) => (
            <div key={i.id} className="flex items-center justify-between border-b py-2">
              <div><strong>{i.invoiceNumber}</strong> · {i.description} ({i.status})</div>
              <div className="flex items-center gap-2">
                <span>Bal {money(i.amountPaisa - i.paidPaisa)}</span>
                {i.status !== "paid" && canFinance && (
                  <button type="button" onClick={() => postLedger({ action: "record_payment", ledgerInvoiceId: i.id, amountRs: Math.round((i.amountPaisa - i.paidPaisa) / 100), method: "Bank transfer" }, "Payment recorded.")} className="rounded bg-emerald-700 px-2 py-1 font-bold text-white">
                    Pay Full
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        <div className="rounded-xl border bg-white p-4 text-xs">
          <h2 className="mb-2 text-sm font-bold">Travel-Agent Commissions ({commissions.length})</h2>
          {commissions.map((c) => (
            <div key={c.id} className="flex items-center justify-between border-b py-2">
              <div><strong>{c.guestName}</strong> ({c.commissionPct}%) · {c.status}</div>
              <div className="flex items-center gap-2">
                <strong>{money(c.commissionPaisa)}</strong>
                {c.status === "payable" && canFinance && (
                  <button type="button" onClick={() => postLedger({ action: "pay_commission", commissionId: c.id, method: "Bank transfer" }, "Commission paid.")} className="rounded bg-slate-900 px-2 py-1 font-bold text-white">
                    Mark Paid
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
