"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { addDays, money, validateGuestIdFormat } from "@/lib/core";

type QuickRoom = {
  id: string;
  number: string;
  housekeeping: string;
  maintenance: boolean;
  roomTypeId: string;
  roomType: { id: string; name: string; baseRate: number };
};

export function QuickCheckInButton({
  rooms,
  today,
}: {
  rooms: QuickRoom[];
  today: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [consent, setConsent] = useState(true);
  const [idType, setIdType] = useState("CNIC");
  const [idNumber, setIdNumber] = useState("");
  const [idOverrideReason, setIdOverrideReason] = useState("");
  const [guestName, setGuestName] = useState("");
  const [ocrText, setOcrText] = useState("");
  const [showOcr, setShowOcr] = useState(false);

  const sellable = rooms.filter((r) => !r.maintenance);
  const [roomId, setRoomId] = useState(
    sellable.find((r) => r.housekeeping !== "dirty")?.id || sellable[0]?.id || ""
  );

  const idCheck = validateGuestIdFormat(idType, idNumber);

  async function runOcr() {
    if (!consent) {
      setErr("Check guest consent before scanning ID.");
      return;
    }
    setErr("");
    const res = await fetch("/api/ocr/cnic", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ consent, text: ocrText }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) { setErr(data.error || "OCR failed."); return; }
    if (data.idNumber) setIdNumber(data.idNumber);
    if (data.idType) setIdType(data.idType);
    if (data.name && !guestName) setGuestName(data.name);
    setMsg(data.message);
  }

  async function submitCheckIn(e: React.FormEvent<HTMLFormElement>, autoCheckIn: boolean) {
    e.preventDefault();
    setBusy(true); setErr(""); setMsg("");
    const fd = new FormData(e.currentTarget);
    const chosenRoom = sellable.find((r) => r.id === roomId) || sellable[0];
    if (!chosenRoom) { setErr("No available room."); setBusy(false); return; }

    if (!idCheck.valid && !idOverrideReason.trim() && autoCheckIn) {
      setErr("ID format warning: enter a valid CNIC/Passport or provide a brief override reason to proceed.");
      setBusy(false);
      return;
    }

    try {
      const res = await fetch("/api/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          guestName,
          phone: fd.get("phone"),
          checkIn: fd.get("checkIn"),
          checkOut: fd.get("checkOut"),
          roomId: chosenRoom.id,
          roomTypeId: chosenRoom.roomTypeId,
          guests: Number(fd.get("guests")),
          source: "Walk-in",
          idType,
          idNumber,
          idConsent: consent,
          nationality: fd.get("nationality"),
          city: fd.get("city"),
          vehicleNumber: fd.get("vehicleNumber"),
          idOverrideReason: !idCheck.valid ? idOverrideReason : undefined,
          autoCheckIn,
          sendSelfCheckIn: !autoCheckIn,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Check-in failed.");
      setMsg(data.message);
      router.refresh();
      setTimeout(() => {
        setOpen(false); setMsg(""); setGuestName(""); setIdNumber(""); setIdOverrideReason("");
      }, 1000);
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Failed.");
    }
    setBusy(false);
  }

  return (
    <>
      <button type="button" className="primary" onClick={() => setOpen(true)}>
        ⚡ 30s Check-In
      </button>

      {open && (
        <div className="modal-backdrop" onClick={() => setOpen(false)}>
          <div className="modal-card" style={{ width: "min(600px, 95vw)" }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <h2>30-Second Digital Check-In</h2>
                <p className="hint">Captures Guest Register details with encrypted CNIC/Passport</p>
              </div>
              <button type="button" className="mini" onClick={() => setOpen(false)}>Close</button>
            </div>

            {err && <div className="error">{err}</div>}
            {msg && <div className="success">{msg}</div>}

            <form onSubmit={(e) => submitCheckIn(e, true)}>
              <div className="row">
                <label>Guest name
                  <input required value={guestName} onChange={(e) => setGuestName(e.target.value)} placeholder="Full name" />
                </label>
                <label>Phone / WhatsApp
                  <input name="phone" required placeholder="03xx-xxxxxxx" />
                </label>
              </div>

              <div className="row">
                <label>ID Type
                  <select value={idType} onChange={(e) => setIdType(e.target.value)}>
                    <option value="CNIC">CNIC</option>
                    <option value="Passport">Passport</option>
                  </select>
                </label>
                <label>CNIC / Passport (encrypted at rest)
                  <input value={idNumber} onChange={(e) => setIdNumber(e.target.value)} placeholder="35202-1234567-1" />
                </label>
              </div>

              {!idCheck.valid && (
                <div className="warn-box" style={{ display: "grid", gap: 6 }}>
                  <span>{idCheck.warning}</span>
                  <input
                    value={idOverrideReason}
                    onChange={(e) => setIdOverrideReason(e.target.value)}
                    placeholder="Override reason (e.g. Rush check-in, guest sending photo on WhatsApp)"
                  />
                </div>
              )}

              <div className="row">
                <label>Nationality
                  <input name="nationality" defaultValue="Pakistani" placeholder="Pakistani / Country" />
                </label>
                <label>City / Address
                  <input name="city" placeholder="e.g. Lahore" />
                </label>
              </div>

              <div className="row">
                <label>Vehicle number (optional)
                  <input name="vehicleNumber" placeholder="e.g. LEA-1234" />
                </label>
                <label>Guests<input type="number" name="guests" min="1" max="10" defaultValue={2} /></label>
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <label style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 500, fontSize: 13 }}>
                  <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} style={{ width: "auto" }} />
                  Guest consents to ID capture &amp; encrypted storage
                </label>
                <button type="button" className="mini" onClick={() => setShowOcr(!showOcr)}>
                  {showOcr ? "Hide OCR" : "CNIC OCR auto-fill"}
                </button>
              </div>

              {showOcr && (
                <div style={{ display: "grid", gap: 8, background: "#f6f8f6", padding: 10, borderRadius: 10, border: "1px solid var(--line)" }}>
                  <label>Paste CNIC/Passport OCR text
                    <textarea rows={2} value={ocrText} onChange={(e) => setOcrText(e.target.value)} placeholder="Name: Tariq Mahmood, CNIC: 35202-1234567-1" />
                  </label>
                  <button type="button" className="mini primary-mini" style={{ width: "fit-content" }} onClick={runOcr}>
                    Extract &amp; Auto-fill
                  </button>
                </div>
              )}

              <div className="row">
                <label>Room
                  <select value={roomId} onChange={(e) => setRoomId(e.target.value)}>
                    {sellable.map((r) => (
                      <option key={r.id} value={r.id}>
                        Room {r.number} ({r.roomType.name}) — {money(r.roomType.baseRate)}/nt [{r.housekeeping}]
                      </option>
                    ))}
                  </select>
                </label>
                <div className="row">
                  <label>Check-in<input type="date" name="checkIn" required defaultValue={today} /></label>
                  <label>Check-out<input type="date" name="checkOut" required defaultValue={addDays(today, 1)} /></label>
                </div>
              </div>

              <div className="actions">
                <button
                  type="button"
                  className="ghost"
                  disabled={busy}
                  onClick={(e) => {
                    const form = e.currentTarget.closest("form");
                    if (form) submitCheckIn({ preventDefault: () => {}, currentTarget: form } as unknown as React.FormEvent<HTMLFormElement>, false);
                  }}
                >
                  Send Self Check-In Link
                </button>
                <button type="submit" className="primary" disabled={busy}>
                  {busy ? "Checking in…" : "Complete Check-In (<30s)"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
