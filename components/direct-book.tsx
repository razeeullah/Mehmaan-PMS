"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { money } from "@/lib/core";

type RoomTypeItem = {
  id: string;
  name: string;
  baseRate: number;
  capacity: number;
};

type Confirmation = {
  reservationId: string;
  roomNumber: string;
  roomTypeName: string;
  totalPaisa: number;
  nights: number;
  checkIn: string;
  checkOut: string;
  guestName: string;
};

function waNumber(phone: string) {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("0")) return "92" + digits.slice(1);
  if (digits.startsWith("92")) return digits;
  return digits;
}

export function DirectBookWidget({
  hotelName,
  hotelWhatsapp,
  roomTypes,
  today,
  tomorrow,
  defaultName = "",
  defaultPhone = "",
}: {
  hotelName: string;
  hotelWhatsapp: string;
  roomTypes: RoomTypeItem[];
  today: string;
  tomorrow: string;
  defaultName?: string;
  defaultPhone?: string;
}) {
  const [checkIn, setCheckIn] = useState(today);
  const [checkOut, setCheckOut] = useState(tomorrow);
  const [roomTypeId, setRoomTypeId] = useState(roomTypes[0]?.id || "");
  const [availMap, setAvailMap] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmed, setConfirmed] = useState<Confirmation | null>(null);

  useEffect(() => {
    if (!checkIn || !checkOut || checkOut <= checkIn) return;
    let active = true;
    fetch(`/api/availability?checkIn=${checkIn}&checkOut=${checkOut}`)
      .then((r) => r.json())
      .then((data) => {
        if (!active || !data.availability) return;
        const next: Record<string, number> = {};
        for (const row of data.availability) next[row.roomTypeId] = row.available;
        setAvailMap(next);
      })
      .catch(() => {});
    return () => { active = false; };
  }, [checkIn, checkOut]);

  const selected = roomTypes.find((t) => t.id === roomTypeId) || roomTypes[0];
  const nights = Math.max(
    0,
    Math.round((new Date(checkOut + "T00:00:00").getTime() - new Date(checkIn + "T00:00:00").getTime()) / 86400000)
  );
  const estTotal = nights > 0 && selected ? selected.baseRate * nights : 0;

  if (confirmed) {
    const waText = encodeURIComponent(
      `Assalam-o-Alaikum ${hotelName}! I just submitted a direct booking:\n` +
      `Ref: ${confirmed.reservationId.slice(0, 8).toUpperCase()}\n` +
      `Name: ${confirmed.guestName}\n` +
      `Room: ${confirmed.roomTypeName} (Room ${confirmed.roomNumber})\n` +
      `Dates: ${confirmed.checkIn} to ${confirmed.checkOut} (${confirmed.nights} night(s))\n` +
      `Total: ${money(confirmed.totalPaisa)}`
    );
    return (
      <div style={{ display: "grid", gap: 14 }}>
        <div className="success">
          <strong>Booking Held!</strong> Reference #{confirmed.reservationId.slice(0, 8).toUpperCase()}
        </div>
        <div className="summary-strip">
          <div><small>Room</small><strong>{confirmed.roomTypeName} (#{confirmed.roomNumber})</strong></div>
          <div><small>Dates</small><strong>{confirmed.checkIn} → {confirmed.checkOut}</strong></div>
          <div><small>Total</small><strong>{money(confirmed.totalPaisa)}</strong></div>
        </div>
        <p className="hint">
          Confirm on WhatsApp for instant approval, or open your Stay Portal to complete pre-check-in (CNIC &amp; arrival preferences) and view your live bill.
        </p>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <a
            className="primary"
            href={`https://wa.me/${waNumber(hotelWhatsapp)}?text=${waText}`}
            target="_blank"
            rel="noreferrer"
          >
            Confirm on WhatsApp
          </a>
          <Link className="ghost" href={`/stay/${confirmed.reservationId}`}>
            Open My Stay Portal →
          </Link>
          <button className="mini" type="button" onClick={() => setConfirmed(null)}>
            Book another room
          </button>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true); setError("");
        const fd = new FormData(e.currentTarget);
        const guestName = String(fd.get("guestName") || "");
        try {
          const res = await fetch("/api/book", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              guestName,
              phone: fd.get("phone"),
              checkIn,
              checkOut,
              roomTypeId,
              guests: Number(fd.get("guests")),
              notes: fd.get("notes"),
            }),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(data.error || "Booking failed.");
          setConfirmed({
            reservationId: data.reservationId,
            roomNumber: data.roomNumber,
            roomTypeName: data.roomTypeName,
            totalPaisa: data.totalPaisa,
            nights: data.nights,
            checkIn,
            checkOut,
            guestName,
          });
        } catch (err) {
          setError(err instanceof Error ? err.message : "Booking failed.");
        }
        setBusy(false);
      }}
    >
      {error && <div className="error">{error}</div>}
      <div className="row">
        <label>Check-in<input type="date" value={checkIn} min={today} onChange={(e) => setCheckIn(e.target.value)} required /></label>
        <label>Check-out<input type="date" value={checkOut} min={checkIn} onChange={(e) => setCheckOut(e.target.value)} required /></label>
      </div>

      <div>
        <label style={{ marginBottom: 6 }}>Select room type (live availability)</label>
        <div style={{ display: "grid", gap: 8 }}>
          {roomTypes.map((rt) => {
            const avail = availMap[rt.id];
            const isSelected = roomTypeId === rt.id;
            const soldOut = avail === 0;
            return (
              <button
                key={rt.id}
                type="button"
                disabled={soldOut}
                onClick={() => setRoomTypeId(rt.id)}
                style={{
                  textAlign: "left",
                  padding: "12px 14px",
                  borderRadius: 12,
                  border: isSelected ? "2px solid var(--green)" : "1px solid var(--line)",
                  background: soldOut ? "#f7f7f7" : isSelected ? "#f4faf7" : "#fff",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  opacity: soldOut ? 0.55 : 1,
                }}
              >
                <div>
                  <strong>{rt.name}</strong>
                  <div className="hint" style={{ fontSize: 12.5 }}>Sleeps {rt.capacity} · {money(rt.baseRate)}/night</div>
                </div>
                {avail !== undefined && (
                  <span className={`badge ${soldOut ? "bad" : avail <= 2 ? "warn" : ""}`}>
                    {soldOut ? "Sold out" : `${avail} left`}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      <div className="row">
        <label>Full name<input name="guestName" required defaultValue={defaultName} placeholder="e.g. Ayesha Khan" /></label>
        <label>Phone / WhatsApp<input name="phone" required defaultValue={defaultPhone} placeholder="03xx-xxxxxxx" /></label>
      </div>

      <div className="row">
        <label>Guests<input name="guests" type="number" min="1" max="10" defaultValue={2} /></label>
        <label>Special requests (optional)<input name="notes" placeholder="Early check-in, airport pickup, high floor…" /></label>
      </div>

      {nights > 0 && (
        <div className="summary-strip">
          <div><small>Duration</small><strong>{nights} night{nights === 1 ? "" : "s"}</strong></div>
          <div><small>Rate</small><strong>{money(selected?.baseRate || 0)}/night</strong></div>
          <div><small>Estimated total</small><strong>{money(estTotal)}</strong></div>
        </div>
      )}

      <button className="primary" disabled={busy || nights <= 0 || availMap[roomTypeId] === 0}>
        {busy ? "Holding room…" : "Reserve room (No prepayment needed)"}
      </button>
    </form>
  );
}
