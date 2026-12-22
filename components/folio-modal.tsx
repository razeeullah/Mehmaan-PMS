"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { addDays, folioTotals, money, nightsBetween } from "@/lib/core";
import { WhatsAppModal } from "./whatsapp-modal";
import { queueOfflineAction } from "@/lib/offline-store";

export type FolioReservation = {
  id: string;
  roomId: string;
  checkIn: string;
  checkOut: string;
  status: string;
  source: string;
  guests: number;
  ratePerNight: number;
  notes?: string | null;
  guest: { id?: string; name: string; phone: string; idType?: string | null; idNumber?: string | null };
  room: { number: string; housekeeping: string; maintenance: boolean; roomType: { name: string } };
  charges: { id: string; label: string; amount: number; createdAt?: string }[];
  payments: { id: string; method: string; amount: number; reference?: string | null; createdAt?: string }[];
};

async function postJson(url: string, body: unknown) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Something went wrong.");
  return data;
}

type PanelMode = null | "shift" | "extend" | "refund" | "split";

export function FolioModal({
  reservation,
  onClose,
}: {
  reservation: FolioReservation;
  onClose: () => void;
}) {
  const router = useRouter();
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [panel, setPanel] = useState<PanelMode>(null);
  const [showWa, setShowWa] = useState(false);
  const [revealedId, setRevealedId] = useState("");

  // Shift state
  const [shiftOptions, setShiftOptions] = useState<{ id: string; number: string; roomTypeName: string; housekeeping: string; diffTotal: number; remainingNights: number }[]>([]);
  const [targetRoomId, setTargetRoomId] = useState("");
  const [rateMode, setRateMode] = useState<"keep" | "new" | "custom">("new");
  const [customAdjRs, setCustomAdjRs] = useState("0");
  const [shiftReason, setShiftReason] = useState("");

  // Extend state
  const [newCheckOut, setNewCheckOut] = useState(addDays(reservation.checkOut, 1));
  const [extendPreview, setExtendPreview] = useState<{
    sameRoomAvailable: boolean;
    deltaNights: number;
    deltaAmountPaisa: number;
    alternatives: { id: string; number: string; roomTypeName: string; housekeeping: string }[];
  } | null>(null);
  const [extendAltRoomId, setExtendAltRoomId] = useState("");

  // Split payment state
  const { charges, paid, balance } = folioTotals(reservation);
  const halfBal = Math.max(0, Math.round(balance / 200));
  const remBal = Math.max(0, Math.round(balance / 100) - halfBal);
  const [splits, setSplits] = useState<{ method: string; amountRs: string }[]>([
    { method: "Cash", amountRs: String(halfBal || 1000) },
    { method: "JazzCash", amountRs: String(remBal || 1000) },
  ]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const nights = nightsBetween(reservation.checkIn, reservation.checkOut);
  const roomNotReady = reservation.status === "confirmed" &&
    (reservation.room.housekeeping === "dirty" || reservation.room.maintenance);
  const paymentStatus = balance <= 0 ? "Settled" : paid > 0 ? "Partial" : "Unpaid";

  async function revealId() {
    if (!reservation.guest.id) return;
    const res = await fetch(`/api/guests/${reservation.guest.id}/reveal`, { method: "POST" });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data.idNumber) setRevealedId(data.idNumber);
  }

  async function openShift() {
    if (panel === "shift") { setPanel(null); return; }
    setPanel("shift"); setErr(""); setMsg("");
    const res = await fetch(`/api/reservations/${reservation.id}/shift`);
    const data = await res.json().catch(() => ({}));
    if (data.candidates) {
      setShiftOptions(data.candidates);
      if (data.candidates[0]) setTargetRoomId(data.candidates[0].id);
    }
  }

  async function checkExtend(dateStr: string) {
    setNewCheckOut(dateStr);
    const res = await fetch(`/api/reservations/${reservation.id}/extend?newCheckOut=${dateStr}`);
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      setExtendPreview(data);
      setExtendAltRoomId(data.alternatives?.[0]?.id || "");
    }
  }

  async function openExtend() {
    if (panel === "extend") { setPanel(null); return; }
    setPanel("extend"); setErr(""); setMsg("");
    await checkExtend(addDays(reservation.checkOut, 1));
  }

  async function handleShift() {
    if (!targetRoomId) return;
    setBusy(true); setErr(""); setMsg("");
    try {
      const data = await postJson(`/api/reservations/${reservation.id}/shift`, {
        targetRoomId,
        rateMode,
        customAdjustmentRs: Number(customAdjRs),
        reason: shiftReason,
      });
      setMsg(data.message);
      setPanel(null);
      router.refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Room shift failed.");
    }
    setBusy(false);
  }

  async function handleExtend() {
    setBusy(true); setErr(""); setMsg("");
    try {
      const data = await postJson(`/api/reservations/${reservation.id}/extend`, {
        newCheckOut,
        targetRoomId: extendPreview?.sameRoomAvailable ? undefined : extendAltRoomId,
      });
      setMsg(data.message);
      setPanel(null);
      router.refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Extend stay failed.");
    }
    setBusy(false);
  }

  async function handleRefund(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setErr("Ye kaam internet anay par hoga (Refunds require online verification).");
      return;
    }
    setBusy(true); setErr(""); setMsg("");
    const fd = new FormData(e.currentTarget);
    try {
      const data = await postJson(`/api/reservations/${reservation.id}/refund`, {
        amountRs: Number(fd.get("amountRs")),
        method: fd.get("method"),
        reason: fd.get("reason"),
        paymentId: fd.get("paymentId") || undefined,
      });
      setMsg(data.message);
      setPanel(null);
      router.refresh();
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Refund failed.");
    }
    setBusy(false);
  }

  async function handleSplitPayment(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(""); setMsg("");
    try {
      const data = await postJson(`/api/reservations/${reservation.id}/split-payment`, {
        splits: splits.map((s) => ({ method: s.method, amountRs: Number(s.amountRs) })),
      });
      setMsg(data.message);
      setPanel(null);
      router.refresh();
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Split payment failed.");
    }
    setBusy(false);
  }

  async function handleFolioSubmit(kind: "charge" | "payment" | "discount", e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true); setMsg(""); setErr("");
    const form = e.currentTarget;
    const fd = new FormData(form);
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      if (kind === "discount") {
        setErr("Ye kaam internet anay par hoga (Discounts require online verification).");
        setBusy(false);
        return;
      }
      queueOfflineAction(
        kind === "charge" ? "folio_charge" : "folio_payment",
        `${reservation.guest.name} Rs ${fd.get("amount")} (${kind === "charge" ? fd.get("label") : fd.get("method")})`,
        { reservationId: reservation.id, label: fd.get("label"), method: fd.get("method"), amount: Number(fd.get("amount")) }
      );
      setMsg("Queued offline — will sync when internet returns.");
      form.reset();
      setBusy(false);
      return;
    }
    try {
      await postJson(`/api/reservations/${reservation.id}/folio`, {
        kind,
        label: fd.get("label"),
        method: fd.get("method"),
        amount: Number(fd.get("amount")),
      });
      setMsg(kind === "charge" ? "Charge added to folio." : kind === "discount" ? "Discount applied." : "Payment recorded.");
      form.reset();
      router.refresh();
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Failed.");
    }
    setBusy(false);
  }

  async function handleAction(action: "checkin" | "checkout" | "cancel") {
    setBusy(true); setMsg(""); setErr("");
    try {
      await postJson(`/api/reservations/${reservation.id}/action`, { action });
      router.refresh();
      onClose();
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Action failed.");
    }
    setBusy(false);
  }

  const selectedShiftRoom = shiftOptions.find((o) => o.id === targetRoomId);
  const splitTotalRs = splits.reduce((s, x) => s + (Number(x.amountRs) || 0), 0);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div>
            <h2>{reservation.guest.name} · Room {reservation.room.number}</h2>
            <p className="hint">
              {reservation.room.roomType.name} · {reservation.checkIn} → {reservation.checkOut} ({nights} night{nights === 1 ? "" : "s"}) · {reservation.source}
            </p>
            <p className="hint">
              Phone: <strong>{reservation.guest.phone}</strong> · Guests: {reservation.guests}
              {reservation.guest.idNumber && (
                <>
                  {" "}· {reservation.guest.idType || "ID"}: <code>{revealedId || reservation.guest.idNumber}</code>
                  {!revealedId && reservation.guest.id && (
                    <button type="button" className="mini" style={{ marginLeft: 6, padding: "2px 7px" }} onClick={revealId}>
                      Reveal
                    </button>
                  )}
                </>
              )}
            </p>
            {reservation.notes && (
              <p className="hint" style={{ color: "var(--ink)", marginTop: 4 }}>Notes: {reservation.notes}</p>
            )}
          </div>
          <div className="no-print" style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            <a className="mini" href={`/api/reservations/${reservation.id}/reg-card`} target="_blank" rel="noreferrer">Reg Card</a>
            <a className="mini" href={`/stay/${reservation.id}`} target="_blank" rel="noreferrer">Guest portal</a>
            <button className="mini" type="button" onClick={() => window.print()}>Print receipt</button>
            <button className="mini" type="button" onClick={() => setShowWa(true)}>Send on WhatsApp</button>
            <button className="mini" type="button" onClick={onClose}>Close</button>
          </div>
        </div>

        {roomNotReady && (
          <div className="warn-box no-print">
            Room {reservation.room.number} is currently marked{" "}
            <strong>{reservation.room.maintenance ? "Maintenance" : reservation.room.housekeeping}</strong>.
          </div>
        )}

        {msg && <div className="success no-print">{msg}</div>}
        {err && <div className="error no-print">{err}</div>}

        <div className="summary-strip" style={{ gridTemplateColumns: "repeat(4, 1fr)" }}>
          <div><small>Charges</small><strong>{money(charges)}</strong></div>
          <div><small>Paid</small><strong>{money(paid)}</strong></div>
          <div>
            <small>Balance due</small>
            <strong style={{ color: balance > 0 ? "var(--red)" : "var(--green)" }}>
              {balance > 0 ? money(balance) : "Settled"}
            </strong>
          </div>
          <div><small>Status</small><strong>{paymentStatus}</strong></div>
        </div>

        {/* One-screen front-desk action bar */}
        {["confirmed", "checked_in"].includes(reservation.status) && (
          <div className="no-print" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="button" className={`tab ${panel === "shift" ? "active" : ""}`} onClick={openShift}>
              Shift Room
            </button>
            <button type="button" className={`tab ${panel === "extend" ? "active" : ""}`} onClick={openExtend}>
              Extend / Shorten Stay
            </button>
            <button type="button" className={`tab ${panel === "split" ? "active" : ""}`} onClick={() => setPanel(panel === "split" ? null : "split")}>
              Split Payment
            </button>
            <button type="button" className={`tab ${panel === "refund" ? "active" : ""}`} onClick={() => setPanel(panel === "refund" ? null : "refund")}>
              Refund
            </button>
          </div>
        )}

        {/* Shift Room Panel */}
        {panel === "shift" && (
          <div className="no-print" style={{ background: "#f6f8f6", padding: 14, borderRadius: 12, border: "1px solid var(--line)", display: "grid", gap: 10 }}>
            <h3>Shift Room</h3>
            {shiftOptions.length === 0 ? (
              <p className="hint">No other available rooms for the remaining nights.</p>
            ) : (
              <>
                <label>Move to available room
                  <select value={targetRoomId} onChange={(e) => setTargetRoomId(e.target.value)}>
                    {shiftOptions.map((o) => (
                      <option key={o.id} value={o.id}>
                        Room {o.number} ({o.roomTypeName} · {o.housekeeping}) — {o.diffTotal === 0 ? "Same rate" : `${o.diffTotal > 0 ? "+" : "-"}${money(Math.abs(o.diffTotal))} (${o.remainingNights} nt)`}
                      </option>
                    ))}
                  </select>
                </label>
                {selectedShiftRoom && selectedShiftRoom.housekeeping !== "inspected" && (
                  <div className="warn-box">
                    Warning: Room {selectedShiftRoom.number} is marked <strong>{selectedShiftRoom.housekeeping}</strong> (not inspected).
                  </div>
                )}
                <label>Rate handling
                  <select value={rateMode} onChange={(e) => setRateMode(e.target.value as "keep" | "new" | "custom")}>
                    <option value="new">Apply new room rate ({selectedShiftRoom ? (selectedShiftRoom.diffTotal >= 0 ? `+${money(selectedShiftRoom.diffTotal)}` : `-${money(Math.abs(selectedShiftRoom.diffTotal))}`) : "Rs 0"})</option>
                    <option value="keep">Keep original rate (Rs 0 folio adjustment)</option>
                    <option value="custom">Custom adjustment (requires reason)</option>
                  </select>
                </label>
                {rateMode === "custom" && (
                  <div className="row">
                    <label>Adjustment (Rs, +/-)<input type="number" value={customAdjRs} onChange={(e) => setCustomAdjRs(e.target.value)} /></label>
                    <label>Reason (required)<input value={shiftReason} onChange={(e) => setShiftReason(e.target.value)} placeholder="e.g. AC upgrade goodwill" /></label>
                  </div>
                )}
                <div className="actions">
                  <button type="button" className="mini" onClick={() => setPanel(null)}>Cancel</button>
                  <button type="button" className="mini primary-mini" disabled={busy} onClick={handleShift}>
                    {busy ? "Shifting…" : "Confirm Room Shift"}
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {/* Extend / Shorten Stay Panel */}
        {panel === "extend" && (
          <div className="no-print" style={{ background: "#f6f8f6", padding: 14, borderRadius: 12, border: "1px solid var(--line)", display: "grid", gap: 10 }}>
            <h3>Extend or Shorten Stay</h3>
            <div style={{ display: "flex", gap: 8, alignItems: "end", flexWrap: "wrap" }}>
              <label style={{ flex: 1 }}>New Check-out Date
                <input type="date" value={newCheckOut} min={addDays(reservation.checkIn, 1)} onChange={(e) => checkExtend(e.target.value)} />
              </label>
              <button type="button" className="mini primary-mini" onClick={() => checkExtend(addDays(newCheckOut, 1))}>
                +1 Night
              </button>
            </div>
            {extendPreview && (
              <>
                <div className="hint" style={{ background: "#fff", padding: "8px 10px", borderRadius: 8, border: "1px solid var(--line)" }}>
                  Change: <strong>{extendPreview.deltaNights > 0 ? `+${extendPreview.deltaNights}` : extendPreview.deltaNights} night(s)</strong> · Folio impact:{" "}
                  <strong>{extendPreview.deltaAmountPaisa >= 0 ? `+${money(extendPreview.deltaAmountPaisa)}` : `-${money(Math.abs(extendPreview.deltaAmountPaisa))}`}</strong>
                </div>
                {!extendPreview.sameRoomAvailable && (
                  <div className="warn-box" style={{ display: "grid", gap: 8 }}>
                    <span>Room {reservation.room.number} is booked for the extended dates. Shift to an available room:</span>
                    {extendPreview.alternatives.length === 0 ? (
                      <strong>No alternative rooms available for those dates.</strong>
                    ) : (
                      <select value={extendAltRoomId} onChange={(e) => setExtendAltRoomId(e.target.value)}>
                        {extendPreview.alternatives.map((a) => (
                          <option key={a.id} value={a.id}>
                            Room {a.number} ({a.roomTypeName} · {a.housekeeping})
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                )}
                <div className="actions">
                  <button type="button" className="mini" onClick={() => setPanel(null)}>Cancel</button>
                  <button
                    type="button"
                    className="mini primary-mini"
                    disabled={busy || extendPreview.deltaNights === 0 || (!extendPreview.sameRoomAvailable && !extendAltRoomId)}
                    onClick={handleExtend}
                  >
                    {busy ? "Updating…" : "Confirm Stay Change"}
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {/* Split Payment Panel */}
        {panel === "split" && (
          <form onSubmit={handleSplitPayment} className="no-print" style={{ background: "#f6f8f6", padding: 14, borderRadius: 12, border: "1px solid var(--line)", display: "grid", gap: 10 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 style={{ margin: 0 }}>Split Payment</h3>
              <button type="button" className="mini" onClick={() => setSplits([...splits, { method: "Card", amountRs: "0" }])}>
                + Add method
              </button>
            </div>
            {splits.map((s, idx) => (
              <div key={idx} className="row">
                <select
                  value={s.method}
                  onChange={(e) => setSplits(splits.map((x, i) => i === idx ? { ...x, method: e.target.value } : x))}
                >
                  <option>Cash</option><option>JazzCash</option><option>Easypaisa</option><option>Card</option><option>Bank transfer</option>
                </select>
                <input
                  type="number"
                  min="1"
                  required
                  value={s.amountRs}
                  onChange={(e) => setSplits(splits.map((x, i) => i === idx ? { ...x, amountRs: e.target.value } : x))}
                />
              </div>
            ))}
            <div className="hint">
              Split total: <strong>Rs {splitTotalRs.toLocaleString("en-PK")}</strong> (Current balance due: {money(Math.max(0, balance))})
            </div>
            <div className="actions">
              <button type="button" className="mini" onClick={() => setPanel(null)}>Cancel</button>
              <button type="submit" className="mini primary-mini" disabled={busy || splitTotalRs <= 0}>
                {busy ? "Recording…" : "Record Split Payment"}
              </button>
            </div>
          </form>
        )}

        {/* Refund Panel */}
        {panel === "refund" && (
          <form onSubmit={handleRefund} className="no-print" style={{ background: "#fff8f8", padding: 14, borderRadius: 12, border: "1px solid #f5c2c0", display: "grid", gap: 10 }}>
            <h3>Issue Refund (Linked Negative Entry)</h3>
            <p className="hint">Original payments are preserved for reconciliation. Large refunds above the Front Desk limit require Owner/Manager approval.</p>
            <div className="row">
              <label>Method
                <select name="method"><option>Cash</option><option>JazzCash</option><option>Easypaisa</option><option>Card</option><option>Bank transfer</option></select>
              </label>
              <label>Amount (Rs)<input name="amountRs" type="number" min="1" required placeholder="1000" /></label>
            </div>
            <div className="row">
              <label>Original payment (optional)
                <select name="paymentId" defaultValue="">
                  <option value="">General folio refund</option>
                  {reservation.payments.filter((p) => p.amount > 0).map((p) => (
                    <option key={p.id} value={p.id}>{p.method} · {money(p.amount)}</option>
                  ))}
                </select>
              </label>
              <label>Reason (required)<input name="reason" required placeholder="e.g. Early departure / overcharge" /></label>
            </div>
            <div className="actions">
              <button type="button" className="mini" onClick={() => setPanel(null)}>Cancel</button>
              <button type="submit" className="mini danger" disabled={busy}>{busy ? "Processing…" : "Confirm Refund"}</button>
            </div>
          </form>
        )}

        <div className="ledger-grid">
          <div>
            <h3>Charges ({reservation.charges.length})</h3>
            {reservation.charges.length === 0 ? (
              <p className="hint">No charges yet.</p>
            ) : (
              <table>
                <thead><tr><th>Item</th><th style={{ textAlign: "right" }}>Amount</th></tr></thead>
                <tbody>
                  {reservation.charges.map((c) => (
                    <tr key={c.id}>
                      <td>{c.label}</td>
                      <td style={{ textAlign: "right", fontWeight: 600 }}>{money(c.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
          <div>
            <h3>Payments &amp; Refunds ({reservation.payments.length})</h3>
            {reservation.payments.length === 0 ? (
              <p className="hint">No payments recorded yet.</p>
            ) : (
              <table>
                <thead><tr><th>Method</th><th style={{ textAlign: "right" }}>Amount</th></tr></thead>
                <tbody>
                  {reservation.payments.map((p) => (
                    <tr key={p.id}>
                      <td>
                        {p.method}
                        {p.reference && <><br /><small className="hint">{p.reference}</small></>}
                      </td>
                      <td style={{ textAlign: "right", fontWeight: 600, color: p.amount < 0 ? "var(--red)" : "var(--green)" }}>
                        {p.amount < 0 ? `-${money(Math.abs(p.amount))}` : money(p.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {["confirmed", "checked_in"].includes(reservation.status) && (
          <div className="ledger-grid no-print" style={{ borderTop: "1px solid var(--line)", paddingTop: 14 }}>
            <form onSubmit={(e) => handleFolioSubmit("charge", e)} style={{ gap: 8 }}>
              <h3>Add charge</h3>
              <label>Category
                <select name="label">
                  <option>Restaurant</option>
                  <option>Laundry</option>
                  <option>Minibar</option>
                  <option>Extra bed</option>
                  <option>Early check-in</option>
                  <option>Late checkout</option>
                  <option>Airport pickup</option>
                </select>
              </label>
              <label>Amount (Rs)<input name="amount" type="number" min="1" required placeholder="1500" /></label>
              <button className="mini primary-mini" disabled={busy}>+ Add charge</button>
            </form>

            <form onSubmit={(e) => handleFolioSubmit("payment", e)} style={{ gap: 8 }}>
              <h3>Take payment</h3>
              <label>Method
                <select name="method">
                  <option>Cash</option>
                  <option>Card</option>
                  <option>JazzCash</option>
                  <option>Easypaisa</option>
                  <option>Bank transfer</option>
                </select>
              </label>
              <label>Amount (Rs)
                <input
                  name="amount"
                  type="number"
                  min="1"
                  required
                  defaultValue={Math.max(1, Math.round(balance / 100))}
                />
              </label>
              <button className="mini primary-mini" disabled={busy}>✓ Record payment</button>
            </form>
          </div>
        )}

        {["confirmed", "checked_in"].includes(reservation.status) && (
          <form onSubmit={(e) => handleFolioSubmit("discount", e)} className="no-print" style={{ display: "grid", gridTemplateColumns: "1fr 140px auto", gap: 8, alignItems: "end", borderTop: "1px solid var(--line)", paddingTop: 12 }}>
            <label>Owner/Manager discount reason<input name="label" required placeholder="Repeat guest / corporate / goodwill" /></label>
            <label>Amount (Rs)<input name="amount" type="number" min="1" required placeholder="1000" /></label>
            <button className="mini" disabled={busy}>Apply discount</button>
          </form>
        )}

        <div className="actions no-print" style={{ borderTop: "1px solid var(--line)", paddingTop: 14 }}>
          {reservation.status === "confirmed" && (
            <>
              <button className="mini danger" type="button" disabled={busy} onClick={() => handleAction("cancel")}>
                Cancel booking
              </button>
              <button className="primary" type="button" disabled={busy} onClick={() => handleAction("checkin")}>
                Check in guest
              </button>
            </>
          )}
          {reservation.status === "checked_in" && (
            <button className="primary" type="button" disabled={busy} onClick={() => handleAction("checkout")}>
              {balance > 0 ? `Check out (${money(balance)} due)` : "Check out guest"}
            </button>
          )}
        </div>
      </div>
      {showWa && (
        <WhatsAppModal
          reservationId={reservation.id}
          defaultTemplate={balance > 0 ? "payment_reminder" : "checkout_bill"}
          onClose={() => setShowWa(false)}
        />
      )}
    </div>
  );
}
