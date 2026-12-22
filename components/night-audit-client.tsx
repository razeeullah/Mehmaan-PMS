"use client";

import { useState } from "react";
import Link from "next/link";
import { money, toPaisa } from "@/lib/core";
import type { NightAuditException, NightAuditPreview } from "@/lib/night-audit";

type Props = {
  initialPreview: NightAuditPreview;
  hotelName: string;
  userRole: string;
};

export function NightAuditClient({ initialPreview, hotelName, userRole }: Props) {
  const [preview, setPreview] = useState<NightAuditPreview>(initialPreview);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  // Carry-over reasons keyed by exception.id
  const [carries, setCarries] = useState<Record<string, { reason: string }>>({});
  // Inline ID completion inputs keyed by exception.id
  const [idInputs, setIdInputs] = useState<Record<string, string>>({});

  // Cash reconciliation
  const [cashCountedRs, setCashCountedRs] = useState<string>(
    String(Math.round(initialPreview.cashReconciliation.cashExpectedPaisa / 100))
  );
  const [varianceReason, setVarianceReason] = useState("");
  const [varianceApprovedBy, setVarianceApprovedBy] = useState("");

  // Config editor (Owner/Manager)
  const [cfgOpen, setCfgOpen] = useState(false);
  const [cfgForm, setCfgForm] = useState({
    noShowFeeMode: initialPreview.config.noShowFeeMode,
    noShowFeeRs: Math.round(initialPreview.config.noShowFeePaisa / 100),
    cashVarianceThresholdRs: Math.round(initialPreview.config.cashVarianceThresholdPaisa / 100),
    roomTaxPct: initialPreview.config.roomTaxPct,
    serviceChargePct: initialPreview.config.serviceChargePct,
    allowFrontDeskAudit: initialPreview.config.allowFrontDeskAudit,
  });

  async function refresh() {
    const res = await fetch("/api/night-audit");
    const data = await res.json();
    if (res.ok && data.preview) {
      setPreview(data.preview);
      setCashCountedRs(String(Math.round(data.preview.cashReconciliation.cashExpectedPaisa / 100)));
    }
  }

  async function runAction(payload: Record<string, unknown>, successText: string) {
    setBusy(true);
    setErr("");
    setMsg("");
    try {
      const res = await fetch("/api/night-audit/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Action failed.");
      setMsg(successText);
      await refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Action failed.");
    } finally {
      setBusy(false);
    }
  }

  async function saveConfig(e: React.FormEvent) {
    e.preventDefault();
    await runAction({ action: "save_config", ...cfgForm }, "Night Audit settings saved.");
    setCfgOpen(false);
  }

  async function closeDay() {
    setBusy(true);
    setErr("");
    setMsg("");
    try {
      const res = await fetch("/api/night-audit/close", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          carries,
          cashCountedRs: Number(cashCountedRs || 0),
          varianceReason,
          varianceApprovedBy,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not close business day.");
      setMsg(
        data.alreadyClosed
          ? `Business date ${preview.businessDate} was already closed.`
          : `Closed ${data.closedBusinessDate}. Business date advanced to ${data.nextBusinessDate}.`
      );
      setCarries({});
      setVarianceReason("");
      await refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not close business day.");
    } finally {
      setBusy(false);
    }
  }

  const countedPaisa = toPaisa(Number(cashCountedRs || 0));
  const variancePaisa = countedPaisa - preview.cashReconciliation.cashExpectedPaisa;
  const overThreshold = Math.abs(variancePaisa) > preview.config.cashVarianceThresholdPaisa;
  const canConfig = ["OWNER", "MANAGER"].includes(userRole);

  const unresolvedCount = preview.exceptions.filter(
    (e) => !carries[e.id]?.reason?.trim()
  ).length;

  function renderActionButtons(e: NightAuditException) {
    return (
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {e.actions.includes("mark_noshow") && (
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              runAction({ action: "mark_noshow", reservationId: e.recordId }, `Marked no-show: ${e.guestName}`)
            }
            className="rounded bg-rose-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-rose-800"
          >
            Mark No-Show
          </button>
        )}
        {e.actions.includes("checkin") && (
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              runAction({ action: "checkin", reservationId: e.recordId }, `Checked in: ${e.guestName}`)
            }
            className="rounded bg-emerald-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-800"
          >
            Check In
          </button>
        )}
        {e.actions.includes("checkout") && (
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              runAction({ action: "checkout", reservationId: e.recordId }, `Checked out: ${e.guestName}`)
            }
            className="rounded bg-slate-800 px-2.5 py-1 text-xs font-semibold text-white hover:bg-slate-900"
          >
            Check Out
          </button>
        )}
        {e.actions.includes("extend_one_night") && (
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              runAction({ action: "extend_one_night", reservationId: e.recordId }, `Extended +1 night: ${e.guestName}`)
            }
            className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            Extend +1 Night
          </button>
        )}
        {e.actions.includes("mark_clean") && e.roomId && (
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              runAction({ action: "mark_clean", roomId: e.roomId }, `Room ${e.roomNumber} marked clean`)
            }
            className="rounded bg-emerald-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-800"
          >
            Mark Room Clean
          </button>
        )}
        {e.actions.includes("post_room_charge") && (
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              runAction({ action: "post_room_charge", reservationId: e.recordId }, `Posted room charge for ${e.guestName}`)
            }
            className="rounded bg-slate-800 px-2.5 py-1 text-xs font-semibold text-white"
          >
            Post Room Charge
          </button>
        )}
        {e.actions.includes("complete_id") && (
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              placeholder="CNIC / Passport"
              value={idInputs[e.id] || ""}
              onChange={(ev) => setIdInputs({ ...idInputs, [e.id]: ev.target.value })}
              className="rounded border border-slate-300 px-2 py-1 text-xs"
            />
            <button
              type="button"
              disabled={busy || !idInputs[e.id]?.trim()}
              onClick={() =>
                runAction(
                  { action: "complete_id", reservationId: e.recordId, idNumber: idInputs[e.id] },
                  `Updated ID for ${e.guestName}`
                )
              }
              className="rounded bg-slate-800 px-2.5 py-1 text-xs font-semibold text-white"
            >
              Save ID
            </button>
          </div>
        )}
        <Link
          href={e.linkHref}
          className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          Open Record
        </Link>
        <div className="flex items-center gap-1.5">
          <input
            type="text"
            placeholder="Carry-over reason..."
            value={carries[e.id]?.reason || ""}
            onChange={(ev) =>
              setCarries({ ...carries, [e.id]: { reason: ev.target.value } })
            }
            className="rounded border border-amber-300 bg-amber-50 px-2 py-1 text-xs text-slate-800"
          />
          {carries[e.id]?.reason?.trim() && (
            <span className="text-xs font-medium text-amber-800">Marked Carry</span>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Night Audit &amp; Day Close</h1>
          <p className="text-sm text-slate-600">
            {hotelName} · Active Business Date:{" "}
            <strong className="text-slate-900">{preview.businessDate}</strong> · Next:{" "}
            {preview.tomorrowDate} (Other staff stay logged in)
          </p>
        </div>
        {canConfig && (
          <button
            type="button"
            onClick={() => setCfgOpen(!cfgOpen)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            {cfgOpen ? "Close Settings" : "Audit Rules & Thresholds"}
          </button>
        )}
      </div>

      {err && <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{err}</div>}
      {msg && <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">{msg}</div>}

      {/* Config Panel */}
      {cfgOpen && canConfig && (
        <form onSubmit={saveConfig} className="rounded-xl border border-slate-200 bg-white p-5 text-xs">
          <h2 className="mb-3 text-sm font-semibold text-slate-900">Night Audit Rules (Owner/Manager)</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="block font-medium text-slate-700">No-Show Fee Rule</label>
              <select
                value={cfgForm.noShowFeeMode}
                onChange={(e) => setCfgForm({ ...cfgForm, noShowFeeMode: e.target.value as "none" | "fixed" | "first_night" })}
                className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              >
                <option value="none">Rs 0 (No fee)</option>
                <option value="fixed">Fixed PKR Fee</option>
                <option value="first_night">First Night Room Rate</option>
              </select>
            </div>
            <div>
              <label className="block font-medium text-slate-700">Fixed No-Show Fee (PKR)</label>
              <input
                type="number"
                min="0"
                value={cfgForm.noShowFeeRs}
                onChange={(e) => setCfgForm({ ...cfgForm, noShowFeeRs: Number(e.target.value) })}
                className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700">Cash Variance Threshold (PKR)</label>
              <input
                type="number"
                min="0"
                value={cfgForm.cashVarianceThresholdRs}
                onChange={(e) => setCfgForm({ ...cfgForm, cashVarianceThresholdRs: Number(e.target.value) })}
                className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700">Nightly Room Tax (%)</label>
              <input
                type="number"
                step="0.1"
                min="0"
                max="100"
                value={cfgForm.roomTaxPct}
                onChange={(e) => setCfgForm({ ...cfgForm, roomTaxPct: Number(e.target.value) })}
                className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700">Service Charge (%)</label>
              <input
                type="number"
                step="0.1"
                min="0"
                max="100"
                value={cfgForm.serviceChargePct}
                onChange={(e) => setCfgForm({ ...cfgForm, serviceChargePct: Number(e.target.value) })}
                className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5"
              />
            </div>
            <label className="flex items-center gap-2 pt-5 font-medium text-slate-700">
              <input
                type="checkbox"
                checked={cfgForm.allowFrontDeskAudit}
                onChange={(e) => setCfgForm({ ...cfgForm, allowFrontDeskAudit: e.target.checked })}
              />
              Allow Front Desk to run Night Audit
            </label>
          </div>
          <button
            type="submit"
            disabled={busy}
            className="mt-3 rounded-lg bg-slate-900 px-4 py-2 font-semibold text-white hover:bg-slate-800"
          >
            Save Settings
          </button>
        </form>
      )}

      {/* 1. Exception List (Core Screen) */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              1. Exception List ({preview.exceptions.length})
            </h2>
            <p className="text-xs text-slate-500">
              Every exception must be actioned inline or explicitly carried over with a reason before closing.
            </p>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              unresolvedCount === 0
                ? "bg-emerald-100 text-emerald-800"
                : "bg-amber-100 text-amber-800"
            }`}
          >
            {unresolvedCount === 0 ? "Ready to Close" : `${unresolvedCount} Pending Disposition`}
          </span>
        </div>

        <div className="space-y-3">
          {preview.exceptions.map((e) => (
            <div key={e.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
              <div className="text-sm font-semibold text-slate-900">{e.title}</div>
              <div className="text-xs text-slate-600">{e.detail}</div>
              {renderActionButtons(e)}
            </div>
          ))}
          {preview.exceptions.length === 0 && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
              No exceptions found for {preview.businessDate}.
            </div>
          )}
        </div>
      </div>

      {/* 2. Automatic Postings Preview + 3. Cash Reconciliation */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-base font-semibold text-slate-900">2. Automatic Room &amp; Tax Postings</h2>
          <p className="mb-3 text-xs text-slate-500">
            Idempotent per business date — re-running never double-posts.
          </p>
          <div className="mb-3 grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-3 text-xs">
            <div>
              <div className="text-slate-500">To Post</div>
              <div className="text-base font-bold">{preview.autoPostings.pendingCount} folios</div>
              <div className="text-slate-500">{preview.autoPostings.alreadyPostedCount} already posted</div>
            </div>
            <div>
              <div className="text-slate-500">Room Revenue</div>
              <div className="text-base font-bold">{money(preview.autoPostings.roomRevenuePaisa)}</div>
            </div>
            <div>
              <div className="text-slate-500">Tax + Service</div>
              <div className="text-base font-bold">{money(preview.autoPostings.taxTotalPaisa)}</div>
            </div>
          </div>
          <div className="max-h-48 overflow-y-auto text-xs">
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-1.5">Room / Guest</th>
                  <th className="py-1.5 text-right">Rate</th>
                  <th className="py-1.5 text-right">Tax</th>
                  <th className="py-1.5 text-right">Status</th>
                </tr>
              </thead>
              <tbody>
                {preview.autoPostings.items.map((item) => (
                  <tr key={item.reservationId} className="border-b border-slate-100">
                    <td className="py-1.5 font-medium">
                      Rm {item.roomNumber} · {item.guestName}
                    </td>
                    <td className="py-1.5 text-right">{money(item.roomRatePaisa)}</td>
                    <td className="py-1.5 text-right">{money(item.taxPaisa)}</td>
                    <td className="py-1.5 text-right">
                      {item.alreadyPosted ? "Posted" : "Pending"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Cash Reconciliation */}
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="text-base font-semibold text-slate-900">3. Cash &amp; Shift Reconciliation</h2>
          <p className="mb-3 text-xs text-slate-500">
            Variance threshold: {money(preview.config.cashVarianceThresholdPaisa)}. Above threshold requires reason + Manager/Owner approval.
          </p>
          <table className="mb-3 w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-1.5">Method</th>
                <th className="py-1.5 text-right">Collected</th>
                <th className="py-1.5 text-right">Refunded</th>
                <th className="py-1.5 text-right">Net</th>
              </tr>
            </thead>
            <tbody>
              {preview.cashReconciliation.byMethod.map((m) => (
                <tr key={m.method} className="border-b border-slate-100">
                  <td className="py-1.5 font-medium">{m.method}</td>
                  <td className="py-1.5 text-right">{money(m.collectedPaisa)}</td>
                  <td className="py-1.5 text-right text-rose-700">{money(m.refundedPaisa)}</td>
                  <td className="py-1.5 text-right font-semibold">{money(m.netPaisa)}</td>
                </tr>
              ))}
              {preview.cashReconciliation.byMethod.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-2 text-center text-slate-500">No payments recorded today.</td>
                </tr>
              )}
            </tbody>
          </table>

          <div className="space-y-2 rounded-lg bg-slate-50 p-3 text-xs">
            <div className="flex items-center justify-between">
              <span>Expected Cash Drawer:</span>
              <strong>{money(preview.cashReconciliation.cashExpectedPaisa)}</strong>
            </div>
            <div className="flex items-center justify-between gap-2">
              <label className="font-medium">Counted Cash (PKR):</label>
              <input
                type="number"
                value={cashCountedRs}
                onChange={(e) => setCashCountedRs(e.target.value)}
                className="w-32 rounded border border-slate-300 bg-white px-2 py-1 text-right font-semibold"
              />
            </div>
            <div className="flex items-center justify-between">
              <span>Cash Variance:</span>
              <strong className={overThreshold ? "text-rose-700" : "text-emerald-700"}>
                {money(variancePaisa)}
              </strong>
            </div>
            {overThreshold && (
              <div className="space-y-2 border-t border-slate-200 pt-2">
                <input
                  type="text"
                  placeholder="Variance reason (required)"
                  value={varianceReason}
                  onChange={(e) => setVarianceReason(e.target.value)}
                  className="w-full rounded border border-rose-300 bg-white px-2 py-1.5"
                />
                {!["OWNER", "MANAGER"].includes(userRole) && (
                  <input
                    type="text"
                    placeholder="Manager/Owner acknowledgement name"
                    value={varianceApprovedBy}
                    onChange={(e) => setVarianceApprovedBy(e.target.value)}
                    className="w-full rounded border border-rose-300 bg-white px-2 py-1.5"
                  />
                )}
              </div>
            )}
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            <span>
              Day Refunds: {preview.cashReconciliation.refunds.length} · Day Discounts:{" "}
              {preview.cashReconciliation.discounts.length}
            </span>
            <button
              type="button"
              disabled={busy || unresolvedCount > 0 || preview.isAlreadyClosed}
              onClick={closeDay}
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {preview.isAlreadyClosed
                ? `Closed (${preview.businessDate})`
                : `Close ${preview.businessDate} & Advance Day`}
            </button>
          </div>
        </div>
      </div>

      {/* 4. Tomorrow Morning Handover View */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="text-base font-semibold text-slate-900">
          4. Morning Handover View — Tomorrow ({preview.tomorrowDate})
        </h2>
        <div className="mt-3 grid grid-cols-1 gap-4 lg:grid-cols-3">
          {(
            [
              ["Arrivals", preview.tomorrowHandover.arrivals],
              ["Departures", preview.tomorrowHandover.departures],
              ["Stayovers", preview.tomorrowHandover.stayovers],
            ] as const
          ).map(([title, rows]) => (
            <div key={title} className="rounded-lg border border-slate-200 p-3">
              <div className="mb-2 text-xs font-semibold uppercase text-slate-600">
                {title} ({rows.length})
              </div>
              <div className="space-y-1.5 text-xs">
                {rows.map((r) => (
                  <div key={r.reservationId} className="flex items-center justify-between rounded bg-slate-50 px-2 py-1.5">
                    <div>
                      <strong>Rm {r.roomNumber}</strong> ({r.housekeeping}) · {r.guestName}
                    </div>
                    <span className="font-semibold">{money(r.balancePaisa)}</span>
                  </div>
                ))}
                {rows.length === 0 && <div className="text-slate-400">None</div>}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 5. Closed Night Audits */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="mb-3 text-base font-semibold text-slate-900">5. Closed Business Dates</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2">Business Date</th>
                <th className="py-2">Closed By</th>
                <th className="py-2 text-right">Room Rev</th>
                <th className="py-2 text-right">Net Collected</th>
                <th className="py-2 text-right">Cash Variance</th>
                <th className="py-2 text-right">Exports</th>
              </tr>
            </thead>
            <tbody>
              {preview.pastAudits.map((a) => (
                <tr key={a.businessDate} className="border-b border-slate-100">
                  <td className="py-2 font-semibold">{a.businessDate}</td>
                  <td className="py-2">{a.closedByName || "Staff"}</td>
                  <td className="py-2 text-right">{money(a.roomRevenuePaisa)}</td>
                  <td className="py-2 text-right">{money(a.collectedNetPaisa)}</td>
                  <td className="py-2 text-right">{money(a.cashVariancePaisa)}</td>
                  <td className="py-2 text-right">
                    <a
                      href={`/api/night-audit/export?date=${a.businessDate}&output=print`}
                      target="_blank"
                      rel="noreferrer"
                      className="mr-2 font-semibold text-slate-700 underline"
                    >
                      PDF/Print
                    </a>
                    <a
                      href={`/api/night-audit/export?date=${a.businessDate}&output=excel`}
                      className="font-semibold text-emerald-700 underline"
                    >
                      Excel
                    </a>
                  </td>
                </tr>
              ))}
              {preview.pastAudits.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-3 text-center text-slate-500">
                    No closed business dates yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
