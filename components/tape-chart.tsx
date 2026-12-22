"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { addDays, money } from "@/lib/core";
import { FolioModal, type FolioReservation } from "./folio-modal";

type TapeRoom = {
  id: string;
  number: string;
  housekeeping: string;
  maintenance: boolean;
  roomTypeId: string;
  roomType: { id: string; name: string; baseRate: number };
};

type TapeReservation = FolioReservation & {
  roomId: string;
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

function shortDay(isoStr: string) {
  const d = new Date(isoStr + "T00:00:00");
  const wd = d.toLocaleDateString("en-US", { weekday: "short" });
  return { wd, num: isoStr.slice(8, 10), mon: isoStr.slice(5, 7) };
}

export function TapeChart({
  rooms,
  reservations,
  today,
  canBook,
}: {
  rooms: TapeRoom[];
  reservations: TapeReservation[];
  today: string;
  canBook: boolean;
}) {
  const router = useRouter();
  const [startOffset, setStartOffset] = useState(0);
  const [selectedRes, setSelectedRes] = useState<TapeReservation | null>(null);
  const [quickBook, setQuickBook] = useState<{ room: TapeRoom; checkIn: string } | null>(null);
  const [qbErr, setQbErr] = useState("");
  const [qbBusy, setQbBusy] = useState(false);

  const days = Array.from({ length: 14 }, (_, i) => addDays(today, startOffset + i));
  const activeRes = reservations.filter((r) => ["confirmed", "checked_in"].includes(r.status));

  return (
    <div>
      <div className="toolbar">
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <button className="mini" type="button" onClick={() => setStartOffset((o) => o - 7)}>← Prev 7d</button>
          <button className="mini" type="button" onClick={() => setStartOffset(0)}>Today</button>
          <button className="mini" type="button" onClick={() => setStartOffset((o) => o + 7)}>Next 7d →</button>
          <span className="hint" style={{ marginLeft: 8 }}>
            Showing {days[0]} to {days[days.length - 1]}
          </span>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <span className="badge">Checked in</span>
          <span className="badge warn">Confirmed</span>
          <span className="badge bad">Maintenance</span>
        </div>
      </div>

      <div className="tape-wrap">
        <table className="tape-table">
          <thead>
            <tr>
              <th className="room-col">Room</th>
              {days.map((d) => {
                const { wd, num, mon } = shortDay(d);
                return (
                  <th key={d} className={d === today ? "today-col" : ""}>
                    <div style={{ fontSize: 11, fontWeight: 500 }}>{wd}</div>
                    <div>{num}/{mon}</div>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {rooms.map((room) => (
              <tr key={room.id}>
                <td className="room-col">
                  <div>
                    {room.number}{" "}
                    <span
                      className={`badge ${room.housekeeping === "dirty" ? "bad" : room.housekeeping === "clean" ? "warn" : ""}`}
                      style={{ fontSize: 10, padding: "1px 5px" }}
                    >
                      {room.housekeeping}
                    </span>
                  </div>
                  <small className="hint" style={{ fontSize: 11.5 }}>{room.roomType.name}</small>
                </td>
                {days.map((d) => {
                  if (room.maintenance) {
                    return (
                      <td key={d} className="tape-cell">
                        <span className="tape-pill maint">Maint</span>
                      </td>
                    );
                  }
                  const res = activeRes.find((r) => r.roomId === room.id && r.checkIn <= d && d < r.checkOut);
                  if (res) {
                    return (
                      <td key={d} className="tape-cell">
                        <button
                          type="button"
                          className={`tape-pill ${res.status}`}
                          title={`${res.guest.name} (${res.checkIn} → ${res.checkOut})`}
                          onClick={() => setSelectedRes(res)}
                        >
                          {res.guest.name.split(" ")[0]}
                        </button>
                      </td>
                    );
                  }
                  return (
                    <td key={d} className="tape-cell">
                      {canBook ? (
                        <button
                          type="button"
                          className="tape-free"
                          style={{ width: "100%", border: 0, background: "transparent", padding: "8px 0" }}
                          title={`Book Room ${room.number} on ${d}`}
                          onClick={() => { setQbErr(""); setQuickBook({ room, checkIn: d }); }}
                        >
                          +
                        </button>
                      ) : (
                        <span className="tape-free">·</span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {selectedRes && (
        <FolioModal reservation={selectedRes} onClose={() => setSelectedRes(null)} />
      )}

      {quickBook && (
        <div className="modal-backdrop" onClick={() => setQuickBook(null)}>
          <div className="modal-card" style={{ width: "min(480px, 95vw)" }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <h2>Quick book · Room {quickBook.room.number}</h2>
                <p className="hint">
                  {quickBook.room.roomType.name} · {money(quickBook.room.roomType.baseRate)}/night
                </p>
              </div>
              <button className="mini" type="button" onClick={() => setQuickBook(null)}>Close</button>
            </div>
            {qbErr && <div className="error">{qbErr}</div>}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setQbBusy(true); setQbErr("");
                const fd = new FormData(e.currentTarget);
                try {
                  await postJson("/api/reservations", {
                    guestName: fd.get("guestName"),
                    phone: fd.get("phone"),
                    checkIn: fd.get("checkIn"),
                    checkOut: fd.get("checkOut"),
                    roomTypeId: quickBook.room.roomTypeId,
                    roomId: quickBook.room.id,
                    guests: Number(fd.get("guests")),
                    source: fd.get("source"),
                  });
                  setQuickBook(null);
                  router.refresh();
                } catch (err) {
                  setQbErr(err instanceof Error ? err.message : "Failed.");
                }
                setQbBusy(false);
              }}
            >
              <label>Guest name<input name="guestName" required placeholder="Full name" /></label>
              <label>Phone / WhatsApp<input name="phone" required placeholder="03xx-xxxxxxx" /></label>
              <div className="row">
                <label>Check-in<input type="date" name="checkIn" required defaultValue={quickBook.checkIn} /></label>
                <label>Check-out<input type="date" name="checkOut" required defaultValue={addDays(quickBook.checkIn, 1)} /></label>
              </div>
              <div className="row">
                <label>Source
                  <select name="source" defaultValue="Walk-in">
                    <option value="Walk-in">Walk-in</option>
                    <option value="Phone">Phone</option>
                    <option value="WhatsApp">WhatsApp</option>
                    <option value="Booking.com">Booking.com</option>
                    <option value="Direct website">Direct website</option>
                  </select>
                </label>
                <label>Guests<input type="number" name="guests" min="1" max="10" defaultValue={2} /></label>
              </div>
              <div className="actions">
                <button className="ghost" type="button" onClick={() => setQuickBook(null)}>Cancel</button>
                <button className="primary" disabled={qbBusy}>{qbBusy ? "Booking…" : "Confirm booking"}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
