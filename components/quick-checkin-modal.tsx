"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { addDays, money, nightsBetween, validateGuestIdFormat } from "@/lib/core";
import { queueOfflineAction } from "@/lib/offline-store";

type QuickRoom = {
  id: string;
  number: string;
  housekeeping: string;
  maintenance: boolean;
  roomTypeId: string;
  roomType: { id: string; name: string; baseRate: number };
};

type LookupMatch = {
  id: string;
  name: string;
  phone: string;
  idType: string;
  maskedId: string | null;
  nationality: string;
  city: string;
  vip: boolean;
  blacklisted: boolean;
  preferences: string;
  totalStays: number;
  lastStay: string | null;
  outstandingPaisa: number;
};

async function compressImageFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const maxW = 900;
      const scale = img.width > maxW ? maxW / img.width : 1;
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext("2d");
      if (!ctx) { URL.revokeObjectURL(url); reject(new Error("Canvas unavailable")); return; }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL("image/jpeg", 0.72);
      URL.revokeObjectURL(url);
      resolve(dataUrl);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Could not read image")); };
    img.src = url;
  });
}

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
  const [doneResId, setDoneResId] = useState<string | null>(null);
  const [doneMsg, setDoneMsg] = useState("");

  const [guestName, setGuestName] = useState("");
  const [phone, setPhone] = useState("");
  const [nationality, setNationality] = useState("Pakistani");
  const [city, setCity] = useState("");
  const [existingGuest, setExistingGuest] = useState<LookupMatch | null>(null);
  const [matches, setMatches] = useState<LookupMatch[]>([]);

  const [consent, setConsent] = useState(true);
  const [idType, setIdType] = useState("CNIC");
  const [idNumber, setIdNumber] = useState("");
  const [idOverrideReason, setIdOverrideReason] = useState("");
  const [idImageData, setIdImageData] = useState("");
  const [imgSizeKb, setImgSizeKb] = useState(0);

  const sellable = rooms
    .filter((r) => !r.maintenance)
    .sort((a, b) => (a.housekeeping === "dirty" ? 1 : 0) - (b.housekeeping === "dirty" ? 1 : 0));
  const [roomId, setRoomId] = useState(sellable[0]?.id || "");
  const [checkIn, setCheckIn] = useState(today);
  const [checkOut, setCheckOut] = useState(addDays(today, 1));
  const [advanceRs, setAdvanceRs] = useState("0");
  const [advanceMethod, setAdvanceMethod] = useState("Cash");
  const [vehicleNumber, setVehicleNumber] = useState("");
  const [guests, setGuests] = useState("2");

  const chosenRoom = sellable.find((r) => r.id === roomId) || sellable[0];
  const nights = Math.max(0, nightsBetween(checkIn, checkOut));
  const ratePaisa = chosenRoom?.roomType.baseRate || 0;
  const totalPaisa = nights * ratePaisa;
  const advPaisa = Math.max(0, Math.round((Number(advanceRs) || 0) * 100));
  const balancePaisa = Math.max(0, totalPaisa - advPaisa);
  const idCheck = validateGuestIdFormat(idType, idNumber);

  // Returning-guest recognition lookup by phone or ID
  useEffect(() => {
    const q = (phone || idNumber).trim();
    if (!open || existingGuest || q.length < 4) {
      setMatches([]);
      return;
    }
    const timer = setTimeout(() => {
      fetch(`/api/guests/lookup?q=${encodeURIComponent(q)}`)
        .then((r) => r.json())
        .then((d) => { if (d.matches) setMatches(d.matches); })
        .catch(() => {});
    }, 200);
    return () => clearTimeout(timer);
  }, [phone, idNumber, open, existingGuest]);

  function pickReturningGuest(m: LookupMatch) {
    setExistingGuest(m);
    setGuestName(m.name);
    setPhone(m.phone);
    setIdType(m.idType);
    setNationality(m.nationality || "Pakistani");
    setCity(m.city || "");
    setMatches([]);
  }

  function resetForm() {
    setDoneResId(null); setDoneMsg(""); setErr("");
    setGuestName(""); setPhone(""); setNationality("Pakistani"); setCity("");
    setExistingGuest(null); setMatches([]);
    setIdNumber(""); setIdOverrideReason(""); setIdImageData(""); setImgSizeKb(0);
    setAdvanceRs("0"); setVehicleNumber("");
    setCheckIn(today); setCheckOut(addDays(today, 1));
  }

  async function handlePhoto(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setErr("");
    try {
      const dataUrl = await compressImageFile(file);
      setIdImageData(dataUrl);
      setImgSizeKb(Math.round((dataUrl.length * 3) / 4 / 1024));
    } catch {
      setErr("Could not process ID photo. You can still complete check-in manually.");
    }
  }

  async function submitCheckIn(autoCheckIn: boolean) {
    if (!chosenRoom) { setErr("No available room."); return; }
    if (!guestName.trim() || !phone.trim()) { setErr("Guest name and phone are required."); return; }
    if (!existingGuest?.maskedId && !idCheck.valid && !idOverrideReason.trim() && autoCheckIn) {
      setErr("ID format warning: enter a valid CNIC/Passport or provide an override reason.");
      return;
    }

    setBusy(true); setErr("");
    const payload = {
      guestName,
      phone,
      checkIn,
      checkOut,
      roomId: chosenRoom.id,
      roomTypeId: chosenRoom.roomTypeId,
      guests: Number(guests) || 2,
      source: "Walk-in",
      idType,
      idNumber: idNumber || undefined,
      idConsent: consent,
      nationality,
      city,
      vehicleNumber,
      idOverrideReason: !idCheck.valid ? idOverrideReason : undefined,
      existingGuestId: existingGuest?.id,
      idImageData: idImageData || undefined,
      advanceAmountRs: Number(advanceRs) || 0,
      advanceMethod,
      autoCheckIn,
      sendSelfCheckIn: !autoCheckIn,
    };

    if (typeof navigator !== "undefined" && !navigator.onLine) {
      queueOfflineAction("walkin", `${guestName} · Room ${chosenRoom.number}`, payload);
      setDoneResId("offline");
      setDoneMsg(`Saved offline — ${guestName} (Room ${chosenRoom.number}) queued for sync.`);
      setBusy(false);
      return;
    }

    try {
      const res = await fetch("/api/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Check-in failed.");
      setDoneResId(data.reservationId);
      setDoneMsg(data.message);
      router.refresh();
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Failed.");
    }
    setBusy(false);
  }

  return (
    <>
      <button type="button" className="primary" onClick={() => { resetForm(); setOpen(true); }}>
        ⚡ 30s Check-In
      </button>

      {open && (
        <div className="modal-backdrop" onClick={() => setOpen(false)}>
          <div className="modal-card" style={{ width: "min(620px, 96vw)" }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <h2>30-Second Digital Check-In</h2>
                <p className="hint">ID stored encrypted for guest-register purposes under hotel retention policy</p>
              </div>
              <button type="button" className="mini" onClick={() => setOpen(false)}>Close</button>
            </div>

            {doneResId ? (
              <div style={{ display: "grid", gap: 14 }}>
                <div className="success"><strong>{doneMsg}</strong></div>
                <div className="actions">
                  <a className="ghost" href={`/api/reservations/${doneResId}/reg-card`} target="_blank" rel="noreferrer">
                    Print Registration Card
                  </a>
                  <button type="button" className="primary" onClick={() => setOpen(false)}>Done</button>
                </div>
              </div>
            ) : (
              <form onSubmit={(e) => { e.preventDefault(); submitCheckIn(true); }}>
                {err && <div className="error">{err}</div>}

                {/* Returning guest match banner */}
                {matches.length > 0 && !existingGuest && (
                  <div className="warn-box" style={{ display: "grid", gap: 6 }}>
                    <strong>Returning guest found (tap to fill &amp; avoid duplicate):</strong>
                    {matches.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        className="mini"
                        style={{ textAlign: "left", display: "flex", justifyContent: "space-between", alignItems: "center" }}
                        onClick={() => pickReturningGuest(m)}
                      >
                        <span>
                          <strong>{m.name}</strong> ({m.phone}) · {m.city || "—"} · {m.totalStays} stay(s)
                          {m.blacklisted && <span className="badge bad" style={{ marginLeft: 6 }}>BLACKLISTED</span>}
                          {m.outstandingPaisa > 0 && <span className="badge warn" style={{ marginLeft: 6 }}>Due {money(m.outstandingPaisa)}</span>}
                        </span>
                        <span className="badge">Fill →</span>
                      </button>
                    ))}
                  </div>
                )}

                {existingGuest && (
                  <div className={existingGuest.blacklisted ? "error" : "success"} style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span>
                      Returning guest: <strong>{existingGuest.name}</strong> ({existingGuest.totalStays} stays{existingGuest.maskedId ? `, ID ${existingGuest.maskedId}` : ""})
                      {existingGuest.preferences ? ` · Prefs: ${existingGuest.preferences}` : ""}
                      {existingGuest.blacklisted ? " — BLACKLISTED" : ""}
                    </span>
                    <button type="button" className="mini" onClick={() => setExistingGuest(null)}>Clear</button>
                  </div>
                )}

                <div className="row">
                  <label>Phone / WhatsApp *
                    <input required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="03xx-xxxxxxx" />
                  </label>
                  <label>Guest full name *
                    <input required value={guestName} onChange={(e) => setGuestName(e.target.value)} placeholder="Full name" />
                  </label>
                </div>

                <div className="row">
                  <label>ID Type
                    <select value={idType} onChange={(e) => setIdType(e.target.value)}>
                      <option value="CNIC">CNIC</option>
                      <option value="Passport">Passport</option>
                    </select>
                  </label>
                  <label>CNIC / Passport (masked in lists)
                    <input value={idNumber} onChange={(e) => setIdNumber(e.target.value)} placeholder={existingGuest?.maskedId || "35202-1234567-1"} />
                  </label>
                </div>

                {!existingGuest?.maskedId && !idCheck.valid && (
                  <div className="warn-box" style={{ display: "grid", gap: 6 }}>
                    <span>{idCheck.warning}</span>
                    <input
                      value={idOverrideReason}
                      onChange={(e) => setIdOverrideReason(e.target.value)}
                      placeholder="Override reason (rush check-in, guest sending ID shortly)"
                    />
                  </div>
                )}

                <div className="row">
                  <label>ID Photo (Camera / Upload, auto-compressed)
                    <input type="file" accept="image/*" capture="environment" onChange={handlePhoto} />
                    {imgSizeKb > 0 && <small className="hint">Compressed to {imgSizeKb} KB (encrypted/restricted)</small>}
                  </label>
                  <label>Room *
                    <select value={roomId} onChange={(e) => setRoomId(e.target.value)}>
                      {sellable.map((r) => (
                        <option key={r.id} value={r.id}>
                          Room {r.number} ({r.roomType.name}) — {money(r.roomType.baseRate)}/nt [{r.housekeeping}]
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                {chosenRoom && chosenRoom.housekeeping !== "inspected" && (
                  <div className="warn-box">
                    Warning: Room {chosenRoom.number} is marked <strong>{chosenRoom.housekeeping}</strong> (not yet inspected by supervisor/front desk).
                  </div>
                )}

                <div className="row">
                  <label>Check-in<input type="date" required value={checkIn} onChange={(e) => setCheckIn(e.target.value)} /></label>
                  <label>Check-out<input type="date" required value={checkOut} onChange={(e) => setCheckOut(e.target.value)} /></label>
                </div>

                <div className="row">
                  <label>Advance Paid (Rs, optional)
                    <input type="number" min="0" value={advanceRs} onChange={(e) => setAdvanceRs(e.target.value)} />
                  </label>
                  <label>Payment Method
                    <select value={advanceMethod} onChange={(e) => setAdvanceMethod(e.target.value)}>
                      <option>Cash</option><option>JazzCash</option><option>Easypaisa</option><option>Card</option><option>Bank transfer</option>
                    </select>
                  </label>
                </div>

                <details>
                  <summary className="hint" style={{ cursor: "pointer" }}>Optional: Nationality, City, Companions, Vehicle</summary>
                  <div style={{ display: "grid", gap: 10, marginTop: 8 }}>
                    <div className="row">
                      <label>Nationality<input value={nationality} onChange={(e) => setNationality(e.target.value)} /></label>
                      <label>City / Address<input value={city} onChange={(e) => setCity(e.target.value)} placeholder="e.g. Lahore" /></label>
                    </div>
                    <div className="row">
                      <label>Guests / Companions<input type="number" min="1" max="10" value={guests} onChange={(e) => setGuests(e.target.value)} /></label>
                      <label>Vehicle Number<input value={vehicleNumber} onChange={(e) => setVehicleNumber(e.target.value)} placeholder="e.g. LEA-1234" /></label>
                    </div>
                  </div>
                </details>

                <label style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 500, fontSize: 13 }}>
                  <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} style={{ width: "auto" }} />
                  Guest informed: ID stored for guest-register purposes
                </label>

                <div className="summary-strip">
                  <div><small>{nights} night(s) × {money(ratePaisa)}</small><strong>{money(totalPaisa)}</strong></div>
                  <div><small>Advance ({advanceMethod})</small><strong>{money(advPaisa)}</strong></div>
                  <div><small>Remaining Balance</small><strong>{money(balancePaisa)}</strong></div>
                </div>

                <div className="actions">
                  <button type="button" className="ghost" disabled={busy} onClick={() => submitCheckIn(false)}>
                    Save Confirmed Only
                  </button>
                  <button type="submit" className="primary" disabled={busy || nights <= 0}>
                    {busy ? "Checking in…" : "Confirm & Check In"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  );
}
