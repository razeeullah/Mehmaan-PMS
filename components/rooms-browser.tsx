"use client";

import { useMemo, useState } from "react";
import { money } from "@/lib/core";
import { HousekeepingButton, MaintenanceButton } from "./client";

type RoomItem = {
  id: string;
  number: string;
  floor: string | null;
  housekeeping: string;
  maintenance: boolean;
  roomType: { name: string; baseRate: number };
  occupant?: { guestName: string; checkOut: string } | null;
};

export function RoomsBrowser({
  rooms,
  canManageMaintenance,
}: {
  rooms: RoomItem[];
  canManageMaintenance: boolean;
}) {
  const [filter, setFilter] = useState("all");

  const counts = useMemo(() => ({
    all: rooms.length,
    vacant: rooms.filter((r) => !r.maintenance && !r.occupant).length,
    occupied: rooms.filter((r) => !r.maintenance && !!r.occupant).length,
    dirty: rooms.filter((r) => r.housekeeping === "dirty").length,
    ready: rooms.filter((r) => !r.maintenance && r.housekeeping !== "dirty").length,
    maintenance: rooms.filter((r) => r.maintenance).length,
  }), [rooms]);

  const filtered = useMemo(() => {
    return rooms.filter((r) => {
      if (filter === "vacant") return !r.maintenance && !r.occupant;
      if (filter === "occupied") return !r.maintenance && !!r.occupant;
      if (filter === "dirty") return r.housekeeping === "dirty";
      if (filter === "ready") return !r.maintenance && r.housekeeping !== "dirty";
      if (filter === "maintenance") return r.maintenance;
      return true;
    });
  }, [rooms, filter]);

  const tabs = [
    { key: "all", label: `All (${counts.all})` },
    { key: "vacant", label: `Vacant (${counts.vacant})` },
    { key: "occupied", label: `Occupied (${counts.occupied})` },
    { key: "dirty", label: `Dirty (${counts.dirty})` },
    { key: "ready", label: `Ready (${counts.ready})` },
    { key: "maintenance", label: `Maintenance (${counts.maintenance})` },
  ];

  return (
    <div>
      <div className="toolbar">
        <div className="tabs">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              className={`tab ${filter === t.key ? "active" : ""}`}
              onClick={() => setFilter(t.key)}
            >
              {t.label}
            </button>
          ))}
        </div>
        <span className="hint">Housekeeping flow: dirty → clean → inspected</span>
      </div>

      {!filtered.length ? (
        <div className="card"><p className="hint">No rooms match this filter.</p></div>
      ) : (
        <div className="grid rooms">
          {filtered.map((room) => {
            const hkCls = room.housekeeping === "dirty" ? "bad" : room.housekeeping === "clean" ? "warn" : "";
            return (
              <div className="card room" key={room.id}>
                <div className="room-head">
                  <strong>{room.number}</strong>
                  <span className={`badge ${hkCls}`}>{room.housekeeping}</span>
                </div>
                <p>
                  {room.roomType.name}
                  {room.floor ? ` · Floor ${room.floor}` : ""}
                </p>
                <p style={{ fontWeight: 600, color: "var(--ink)" }}>{money(room.roomType.baseRate)}/night</p>
                <div>
                  {room.maintenance ? (
                    <span className="badge bad">Out of order</span>
                  ) : room.occupant ? (
                    <div className="badge" style={{ display: "inline-flex", flexDirection: "column", alignItems: "flex-start", borderRadius: 10, padding: "5px 9px" }}>
                      <span>Occupied · {room.occupant.guestName}</span>
                      <small style={{ fontWeight: 500, opacity: 0.85 }}>Out: {room.occupant.checkOut}</small>
                    </div>
                  ) : (
                    <span className="badge grey">Vacant</span>
                  )}
                </div>
                <div className="room-actions">
                  <HousekeepingButton id={room.id} current={room.housekeeping} />
                  {canManageMaintenance && (
                    <MaintenanceButton id={room.id} maintenance={room.maintenance} />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
