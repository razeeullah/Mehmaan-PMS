"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";

export type RegisterRow = {
  reservationId: string;
  guestId: string;
  guestName: string;
  idType: string;
  maskedId: string | null;
  nationality: string;
  phone: string;
  city: string;
  roomNumber: string;
  checkIn: string;
  checkOut: string;
  checkInAt: string | null;
  checkOutAt: string | null;
  guests: number;
  vehicleNumber: string;
  status: string;
  source: string;
  idOverrideReason: string | null;
};

export function RegisterBrowser({
  rows,
  defaultFrom,
  defaultTo,
  canEditConfig,
  hotelName,
  hotelAddress,
  registerLicenseNo,
  registerFormat,
}: {
  rows: RegisterRow[];
  defaultFrom: string;
  defaultTo: string;
  canEditConfig: boolean;
  hotelName: string;
  hotelAddress: string;
  registerLicenseNo: string;
  registerFormat: string;
}) {
  const router = useRouter();
  const [from, setFrom] = useState(defaultFrom);
  const [to, setTo] = useState(defaultTo);
  const [statusFilter, setStatusFilter] = useState<"all" | "checked_in" | "checked_out" | "confirmed">("all");
  const [natFilter, setNatFilter] = useState<"all" | "pakistani" | "foreign">("all");
  const [query, setQuery] = useState("");
  const [revealed, setRevealed] = useState<Record<string, string>>({});
  const [revealingId, setRevealingId] = useState("");
  const [showConfig, setShowConfig] = useState(false);
  const [cfgMsg, setCfgMsg] = useState("");
  const [cfgErr, setCfgErr] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter((r) => {
      if (from && r.checkOut < from) return false;
      if (to && r.checkIn > to) return false;
      if (statusFilter !== "all" && r.status !== statusFilter) return false;
      const isPk = (r.nationality || "Pakistani").toLowerCase() === "pakistani";
      if (natFilter === "pakistani" && !isPk) return false;
      if (natFilter === "foreign" && isPk) return false;
      if (!q) return true;
      const rev = (revealed[r.guestId] || "").toLowerCase();
      return (
        r.guestName.toLowerCase().includes(q) ||
        r.phone.toLowerCase().includes(q) ||
        (r.maskedId || "").toLowerCase().includes(q) ||
        rev.includes(q) ||
        r.roomNumber.toLowerCase().includes(q)
      );
    });
  }, [rows, from, to, statusFilter, natFilter, query, revealed]);

  const missingIdCount = filtered.filter((r) => !r.maskedId).length;

  async function revealId(guestId: string) {
    setRevealingId(guestId);
    try {
      const res = await fetch(`/api/guests/${guestId}/reveal`, { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.idNumber) {
        setRevealed((prev) => ({ ...prev, [guestId]: data.idNumber }));
      }
    } finally {
      setRevealingId("");
    }
  }

  return (
    <div style={{ display: "grid", gap: 16 }}>
      {missingIdCount > 0 && (
        <div className="warn-box">
          <strong>{missingIdCount} record(s)</strong> in this range are missing CNIC/Passport numbers. Complete guest IDs before exporting if required.
        </div>
      )}

      <div className="card" style={{ display: "grid", gap: 14 }}>
        <div className="toolbar" style={{ marginBottom: 0 }}>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <label style={{ fontSize: 12.5 }}>From<input type="date" value={from} onChange={(e) => setFrom(e.target.value)} style={{ width: "auto" }} /></label>
            <label style={{ fontSize: 12.5 }}>To<input type="date" value={to} onChange={(e) => setTo(e.target.value)} style={{ width: "auto" }} /></label>
            <label style={{ fontSize: 12.5 }}>Status
              <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)} style={{ width: "auto" }}>
                <option value="all">All stays</option>
                <option value="checked_in">In-house</option>
                <option value="checked_out">Checked out</option>
                <option value="confirmed">Confirmed</option>
              </select>
            </label>
            <label style={{ fontSize: 12.5 }}>Nationality
              <select value={natFilter} onChange={(e) => setNatFilter(e.target.value as typeof natFilter)} style={{ width: "auto" }}>
                <option value="all">All guests</option>
                <option value="pakistani">Pakistani</option>
                <option value="foreign">Foreign</option>
              </select>
            </label>
          </div>

          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <input
              className="search-input"
              type="search"
              placeholder="Search name, phone, ID, room…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <a
              className="mini primary-mini"
              href={`/api/reports/register?from=${from}&to=${to}&output=csv&format=${registerFormat}`}
            >
              Export Excel (CSV)
            </a>
            <a
              className="mini"
              href={`/api/reports/register?from=${from}&to=${to}&output=print&format=${registerFormat}`}
              target="_blank"
              rel="noreferrer"
            >
              Export PDF (Print)
            </a>
            {canEditConfig && (
              <>
                <button type="button" className="mini" onClick={() => setShowConfig(!showConfig)}>
                  Header settings
                </button>
                <button
                  type="button"
                  className="mini danger"
                  onClick={async () => {
                    const res = await fetch("/api/guests/retention", { method: "POST" });
                    const data = await res.json().catch(() => ({}));
                    setCfgMsg(data.message || data.error || "");
                    router.refresh();
                  }}
                >
                  Purge Expired IDs
                </button>
              </>
            )}
          </div>
        </div>

        {showConfig && canEditConfig && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setCfgMsg(""); setCfgErr("");
              const fd = new FormData(e.currentTarget);
              const res = await fetch("/api/hotel/register-settings", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  name: fd.get("name"),
                  address: fd.get("address"),
                  registerLicenseNo: fd.get("registerLicenseNo"),
                  registerFormat: fd.get("registerFormat"),
                }),
              });
              const data = await res.json().catch(() => ({}));
              if (!res.ok) setCfgErr(data.error || "Failed.");
              else { setCfgMsg(data.message); router.refresh(); }
            }}
            style={{ background: "#f6f8f6", padding: 14, borderRadius: 12, border: "1px solid var(--line)" }}
          >
            <h3>Guest Register Header Settings</h3>
            {cfgMsg && <div className="success">{cfgMsg}</div>}
            {cfgErr && <div className="error">{cfgErr}</div>}
            <div className="row">
              <label>Hotel name on PDF<input name="name" required defaultValue={hotelName} /></label>
              <label>Licence / Registration No. (optional)<input name="registerLicenseNo" defaultValue={registerLicenseNo} placeholder="Enter hotel licence/reg # if applicable" /></label>
            </div>
            <div className="row">
              <label>Hotel address on PDF<input name="address" required defaultValue={hotelAddress} /></label>
              <label>Register format
                <select name="registerFormat" defaultValue={registerFormat}>
                  <option value="standard">Standard Guest Register</option>
                  <option value="detailed">Detailed (includes companions &amp; source)</option>
                </select>
              </label>
            </div>
            <div className="actions">
              <button type="submit" className="mini primary-mini">Save Header Settings</button>
            </div>
          </form>
        )}

        {!filtered.length ? (
          <p className="hint">No guest register entries match the selected filters.</p>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table>
              <thead>
                <tr>
                  <th>S.No</th>
                  <th>Guest</th>
                  <th>CNIC / Passport</th>
                  <th>Nationality</th>
                  <th>City / Address</th>
                  <th>Room</th>
                  <th>Check-In / Out</th>
                  <th>Vehicle</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((r, idx) => {
                  const fullId = revealed[r.guestId];
                  return (
                    <tr key={r.reservationId}>
                      <td>{idx + 1}</td>
                      <td>
                        <strong>{r.guestName}</strong>
                        <br />
                        <small className="hint">{r.phone} · {r.guests} guest(s) · {r.source}</small>
                      </td>
                      <td>
                        {r.maskedId ? (
                          <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                            <span style={{ fontFamily: "monospace", fontSize: 13 }}>
                              {r.idType}: {fullId || r.maskedId}
                            </span>
                            {!fullId && (
                              <button
                                type="button"
                                className="mini"
                                disabled={revealingId === r.guestId}
                                onClick={() => revealId(r.guestId)}
                              >
                                {revealingId === r.guestId ? "…" : "Reveal"}
                              </button>
                            )}
                          </div>
                        ) : (
                          <div>
                            <span className="badge bad">Missing ID</span>
                            {r.idOverrideReason && (
                              <div className="hint" style={{ fontSize: 11.5 }}>Override: {r.idOverrideReason}</div>
                            )}
                          </div>
                        )}
                      </td>
                      <td>{r.nationality}</td>
                      <td>{r.city || <span className="hint">—</span>}</td>
                      <td><strong>{r.roomNumber}</strong></td>
                      <td>
                        {r.checkIn} → {r.checkOut}
                        {(r.checkInAt || r.checkOutAt) && (
                          <div className="hint" style={{ fontSize: 11.5 }}>
                            {r.checkInAt ? `In ${r.checkInAt.slice(11, 16)}` : ""}
                            {r.checkOutAt ? ` · Out ${r.checkOutAt.slice(11, 16)}` : ""}
                          </div>
                        )}
                      </td>
                      <td>{r.vehicleNumber || <span className="hint">—</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
