"use client";

import { useMemo, useState } from "react";
import { folioTotals, money, nightsBetween } from "@/lib/core";
import { ReservationActions } from "./client";
import type { FolioReservation } from "./folio-modal";

const STATUS_LABELS: Record<string, string> = {
  confirmed: "Confirmed",
  checked_in: "Checked in",
  checked_out: "Checked out",
  cancelled: "Cancelled",
};

export function ReservationsBrowser({
  reservations,
  today,
  actions,
}: {
  reservations: FolioReservation[];
  today: string;
  actions: boolean;
}) {
  const [tab, setTab] = useState("active");
  const [query, setQuery] = useState("");

  const counts = useMemo(() => ({
    active: reservations.filter((r) => ["confirmed", "checked_in"].includes(r.status)).length,
    arrivals: reservations.filter((r) => r.status === "confirmed" && r.checkIn === today).length,
    in_house: reservations.filter((r) => r.status === "checked_in").length,
    departures: reservations.filter((r) => r.status === "checked_in" && r.checkOut === today).length,
    checked_out: reservations.filter((r) => r.status === "checked_out").length,
    all: reservations.length,
  }), [reservations, today]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return reservations.filter((r) => {
      if (tab === "active" && !["confirmed", "checked_in"].includes(r.status)) return false;
      if (tab === "arrivals" && !(r.status === "confirmed" && r.checkIn === today)) return false;
      if (tab === "in_house" && r.status !== "checked_in") return false;
      if (tab === "departures" && !(r.status === "checked_in" && r.checkOut === today)) return false;
      if (tab === "checked_out" && r.status !== "checked_out") return false;
      if (!q) return true;
      return (
        r.guest.name.toLowerCase().includes(q) ||
        r.guest.phone.toLowerCase().includes(q) ||
        r.room.number.toLowerCase().includes(q) ||
        r.source.toLowerCase().includes(q)
      );
    });
  }, [reservations, tab, query, today]);

  const tabs = [
    { key: "active", label: `Active (${counts.active})` },
    { key: "arrivals", label: `Arrivals today (${counts.arrivals})` },
    { key: "in_house", label: `In-house (${counts.in_house})` },
    { key: "departures", label: `Departures (${counts.departures})` },
    { key: "checked_out", label: `Checked out (${counts.checked_out})` },
    { key: "all", label: `All (${counts.all})` },
  ];

  return (
    <div>
      <div className="toolbar">
        <div className="tabs">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              className={`tab ${tab === t.key ? "active" : ""}`}
              onClick={() => setTab(t.key)}
            >
              {t.label}
            </button>
          ))}
        </div>
        <input
          className="search-input"
          type="search"
          placeholder="Search guest, phone, room, source…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      {!filtered.length ? (
        <p className="hint">No reservations match your filter.</p>
      ) : (
        <div style={{ overflowX: "auto" }}>
          <table>
            <thead>
              <tr>
                <th>Guest</th>
                <th>Room</th>
                <th>Stay</th>
                <th>Status</th>
                <th>Balance</th>
                {actions && <th>Actions</th>}
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => {
                const balance = folioTotals(r as never).balance;
                const cls = r.status === "checked_in" ? "" : r.status === "confirmed" ? "warn" : "grey";
                const hkCls = r.room.housekeeping === "dirty" ? "bad" : r.room.housekeeping === "clean" ? "warn" : "";
                return (
                  <tr key={r.id}>
                    <td>
                      <strong>{r.guest.name}</strong>
                      <br />
                      <small className="hint">{r.guest.phone} · {r.source}</small>
                    </td>
                    <td>
                      <strong>{r.room.number}</strong>{" "}
                      {r.status === "confirmed" && (
                        <span className={`badge ${hkCls}`} style={{ fontSize: 10.5, padding: "2px 6px" }}>
                          {r.room.maintenance ? "Maint" : r.room.housekeeping}
                        </span>
                      )}
                      <br />
                      <small className="hint">{r.room.roomType.name}</small>
                    </td>
                    <td>
                      {r.checkIn} → {r.checkOut}
                      <br />
                      <small className="hint">{nightsBetween(r.checkIn, r.checkOut)} night(s), {r.guests} guest(s)</small>
                    </td>
                    <td><span className={`badge ${cls}`}>{STATUS_LABELS[r.status] || r.status}</span></td>
                    <td>
                      {balance > 0 ? (
                        <span className="badge bad">{money(balance)} due</span>
                      ) : (
                        <span className="badge">Settled</span>
                      )}
                    </td>
                    {actions && (
                      <td>
                        <ReservationActions reservation={r} balance={balance} />
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
