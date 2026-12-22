"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { folioTotals, money, nightsBetween } from "@/lib/core";
import { WhatsAppModal } from "./whatsapp-modal";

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
  guest: { name: string; phone: string; idNumber?: string | null };
  room: { number: string; housekeeping: string; maintenance: boolean; roomType: { name: string } };
  charges: { id: string; label: string; amount: number; createdAt?: string }[];
  payments: { id: string; method: string; amount: number; createdAt?: string }[];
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

function waNumber(phone: string) {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("0")) return "92" + digits.slice(1);
  if (digits.startsWith("92")) return digits;
  return digits;
}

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
  const [showShift, setShowShift] = useState(false);
  const [showWa, setShowWa] = useState(false);
  const [shiftOptions, setShiftOptions] = useState<{ id: string; number: string; roomTypeName: string; housekeeping: string; diffTotal: number; remainingNights: number }[]>([]);
  const [targetRoomId, setTargetRoomId] = useState("");
  const [adjustRate, setAdjustRate] = useState(true);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const { charges, paid, balance } = folioTotals(reservation);
  const nights = nightsBetween(reservation.checkIn, reservation.checkOut);
  const roomNotReady = reservation.status === "confirmed" &&
    (reservation.room.housekeeping === "dirty" || reservation.room.maintenance);

  const waText = encodeURIComponent(
    `Assalam-o-Alaikum ${reservation.guest.name}! Regarding your stay (Room ${reservation.room.number}, ${reservation.checkIn} to ${reservation.checkOut}): ` +
    (balance > 0
      ? `Total charges ${money(charges)}, Paid ${money(paid)}, Remaining balance ${money(balance)}.`
      : `Your folio of ${money(charges)} is settled. Thank you for staying with us!`)
  );

  async function handleFolioSubmit(kind: "charge" | "payment" | "discount", e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true); setMsg(""); setErr("");
    const form = e.currentTarget;
    const fd = new FormData(form);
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

  async function openShift() {
    setShowShift(!showShift);
    if (!showShift && shiftOptions.length === 0) {
      const res = await fetch(`/api/reservations/${reservation.id}/shift`);
      const data = await res.json().catch(() => ({}));
      if (data.candidates) {
        setShiftOptions(data.candidates);
        if (data.candidates[0]) setTargetRoomId(data.candidates[0].id);
      }
    }
  }

  async function handleShift() {
    if (!targetRoomId) return;
    setBusy(true); setErr(""); setMsg("");
    try {
      const data = await postJson(`/api/reservations/${reservation.id}/shift`, { targetRoomId, adjustRate });
      setMsg(data.message);
      setShowShift(false);
      router.refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Room shift failed.");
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

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div>
            <h2>Folio · {reservation.guest.name}</h2>
            <p className="hint">
              Room {reservation.room.number} ({reservation.room.roomType.name}) · {reservation.checkIn} → {reservation.checkOut} ({nights} night{nights === 1 ? "" : "s"}) · {reservation.source}
            </p>
            <p className="hint">
              Phone: {reservation.guest.phone} · Guests: {reservation.guests}
              {reservation.guest.idNumber ? ` · ID: ${reservation.guest.idNumber}` : ""}
            </p>
            {reservation.notes && (
              <p className="hint" style={{ color: "var(--ink)", marginTop: 4 }}>Notes: {reservation.notes}</p>
            )}
          </div>
          <div className="no-print" style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            <a className="mini" href={`/stay/${reservation.id}`} target="_blank" rel="noreferrer">Guest portal</a>
            {["confirmed", "checked_in"].includes(reservation.status) && (
              <button className="mini" type="button" onClick={openShift}>Shift room</button>
            )}
            <button className="mini" type="button" onClick={() => window.print()}>Print receipt</button>
            <button className="mini" type="button" onClick={() => setShowWa(true)}>Send on WhatsApp</button>
            <button className="mini" type="button" onClick={onClose}>Close</button>
          </div>
        </div>

        {roomNotReady && (
          <div className="warn-box no-print">
            Room {reservation.room.number} is currently marked{" "}
            <strong>{reservation.room.maintenance ? "Maintenance" : reservation.room.housekeeping}</strong>.
            Coordinate with housekeeping before handing over keys.
          </div>
        )}

        {msg && <div className="success no-print">{msg}</div>}
        {err && <div className="error no-print">{err}</div>}

        {showShift && (
          <div className="no-print" style={{ background: "#f6f8f6", padding: 12, borderRadius: 12, border: "1px solid var(--line)", display: "grid", gap: 10 }}>
            <h3>One-Click Room Shift</h3>
            {shiftOptions.length === 0 ? (
              <p className="hint">No other available rooms for these dates.</p>
            ) : (
              <>
                <label>Move to available room
                  <select value={targetRoomId} onChange={(e) => setTargetRoomId(e.target.value)}>
                    {shiftOptions.map((o) => (
                      <option key={o.id} value={o.id}>
                        Room {o.number} ({o.roomTypeName}, {o.housekeeping}) — {o.diffTotal === 0 ? "Same rate" : `${o.diffTotal > 0 ? "+" : "-"}${money(Math.abs(o.diffTotal))} (${o.remainingNights} nt)`}
                      </option>
                    ))}
                  </select>
                </label>
                <label style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 500, fontSize: 13 }}>
                  <input type="checkbox" checked={adjustRate} onChange={(e) => setAdjustRate(e.target.checked)} style={{ width: "auto" }} />
                  Apply rate difference to guest folio
                </label>
                <div className="actions">
                  <button type="button" className="mini" onClick={() => setShowShift(false)}>Cancel</button>
                  <button type="button" className="mini primary-mini" disabled={busy} onClick={handleShift}>
                    {busy ? "Shifting…" : "Confirm Room Shift"}
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        <div className="summary-strip">
          <div><small>Total charges</small><strong>{money(charges)}</strong></div>
          <div><small>Total paid</small><strong>{money(paid)}</strong></div>
          <div>
            <small>Balance due</small>
            <strong style={{ color: balance > 0 ? "var(--red)" : "var(--green)" }}>
              {balance > 0 ? money(balance) : "Settled"}
            </strong>
          </div>
        </div>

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
            <h3>Payments ({reservation.payments.length})</h3>
            {reservation.payments.length === 0 ? (
              <p className="hint">No payments recorded yet.</p>
            ) : (
              <table>
                <thead><tr><th>Method</th><th style={{ textAlign: "right" }}>Amount</th></tr></thead>
                <tbody>
                  {reservation.payments.map((p) => (
                    <tr key={p.id}>
                      <td>{p.method}</td>
                      <td style={{ textAlign: "right", fontWeight: 600, color: "var(--green)" }}>{money(p.amount)}</td>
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
              <h3>Record payment</h3>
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
