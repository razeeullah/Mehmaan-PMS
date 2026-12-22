"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { money } from "@/lib/core";
import { WhatsAppModal } from "./whatsapp-modal";

export type GuestCrmRow = {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  idNumber: string | null;
  vip: boolean;
  stays: number;
  totalSpentPaisa: number;
  lastStay: string | null;
};

export function GuestsBrowser({ guests }: { guests: GuestCrmRow[] }) {
  const router = useRouter();
  const [filter, setFilter] = useState<"all" | "vip" | "repeat">("all");
  const [query, setQuery] = useState("");
  const [busyId, setBusyId] = useState("");
  const [waGuestId, setWaGuestId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return guests.filter((g) => {
      if (filter === "vip" && !g.vip) return false;
      if (filter === "repeat" && g.stays < 2) return false;
      if (!q) return true;
      return (
        g.name.toLowerCase().includes(q) ||
        g.phone.toLowerCase().includes(q) ||
        (g.idNumber || "").toLowerCase().includes(q)
      );
    });
  }, [guests, filter, query]);

  async function toggleVip(g: GuestCrmRow) {
    setBusyId(g.id);
    try {
      await fetch(`/api/guests/${g.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ vip: !g.vip }),
      });
      router.refresh();
    } finally {
      setBusyId("");
    }
  }

  return (
    <div>
      <div className="toolbar">
        <div className="tabs">
          <button type="button" className={`tab ${filter === "all" ? "active" : ""}`} onClick={() => setFilter("all")}>
            All ({guests.length})
          </button>
          <button type="button" className={`tab ${filter === "vip" ? "active" : ""}`} onClick={() => setFilter("vip")}>
            VIPs ({guests.filter((g) => g.vip).length})
          </button>
          <button type="button" className={`tab ${filter === "repeat" ? "active" : ""}`} onClick={() => setFilter("repeat")}>
            Repeat ({guests.filter((g) => g.stays >= 2).length})
          </button>
        </div>
        <input
          className="search-input"
          type="search"
          placeholder="Search name, phone, CNIC…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      {!filtered.length ? (
        <p className="hint">No guests match this filter.</p>
      ) : (
        <div style={{ overflowX: "auto" }}>
          <table>
            <thead>
              <tr>
                <th>Guest</th>
                <th>CNIC / ID</th>
                <th>Stays</th>
                <th>Total Spend</th>
                <th>Last Stay</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((g) => (
                <tr key={g.id}>
                  <td>
                    <strong>{g.name}</strong>{" "}
                    {g.vip && <span className="badge brass">VIP</span>}
                    <br />
                    <small className="hint">{g.phone}{g.email ? ` · ${g.email}` : ""}</small>
                  </td>
                  <td>{g.idNumber || <span className="hint">—</span>}</td>
                  <td>{g.stays}</td>
                  <td><strong>{money(g.totalSpentPaisa)}</strong></td>
                  <td>{g.lastStay || <span className="hint">—</span>}</td>
                  <td>
                    <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                      <button
                        type="button"
                        className={g.vip ? "mini" : "mini primary-mini"}
                        disabled={busyId === g.id}
                        onClick={() => toggleVip(g)}
                      >
                        {g.vip ? "Remove VIP" : "Mark VIP"}
                      </button>
                      <button type="button" className="mini" onClick={() => setWaGuestId(g.id)}>
                        WhatsApp
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {waGuestId && (
        <WhatsAppModal
          guestId={waGuestId}
          defaultTemplate="review_request"
          onClose={() => setWaGuestId(null)}
        />
      )}
    </div>
  );
}
