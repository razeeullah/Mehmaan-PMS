"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { money } from "@/lib/core";
import type { IcalBlock, OtaDraft, OtaRoomMapping } from "@/lib/db";
import type { OverbookingAlert } from "@/lib/ota-alerts";

type RoomTypeItem = {
  id: string;
  name: string;
  baseRate: number;
  otaAllotment?: number | null;
  icalToken?: string | null;
  icalImportUrl?: string | null;
};

export function OtaInboxClient({
  drafts,
  mappings,
  roomTypes,
  icalBlocks,
  alerts,
  inboundToken,
  commissions,
  canManageSettings,
}: {
  drafts: OtaDraft[];
  mappings: OtaRoomMapping[];
  roomTypes: RoomTypeItem[];
  icalBlocks: IcalBlock[];
  alerts: OverbookingAlert[];
  inboundToken: string;
  commissions: Record<string, number>;
  canManageSettings: boolean;
}) {
  const router = useRouter();
  const [rawEmail, setRawEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  // Per-draft edits
  const [draftEdits, setDraftEdits] = useState<Record<string, { roomTypeId: string; overrideReason: string; guestName: string; phone: string; checkIn: string; checkOut: string }>>({});

  // Mapping form
  const [mapChannel, setMapChannel] = useState("Booking.com");
  const [mapOtaName, setMapOtaName] = useState("");
  const [mapRtId, setMapRtId] = useState(roomTypes[0]?.id || "");

  // Commissions & allotments
  const [bookingComPct, setBookingComPct] = useState(String(commissions["Booking.com"] ?? 15));
  const [agodaPct, setAgodaPct] = useState(String(commissions["Agoda"] ?? 15));
  const [allotments, setAllotments] = useState<Record<string, string>>(
    Object.fromEntries(roomTypes.map((rt) => [rt.id, rt.otaAllotment !== null && rt.otaAllotment !== undefined ? String(rt.otaAllotment) : ""]))
  );
  const [icsPaste, setIcsPaste] = useState<Record<string, string>>({});

  function getEdit(d: OtaDraft) {
    return (
      draftEdits[d.id] || {
        roomTypeId: d.roomTypeId || "",
        overrideReason: "",
        guestName: d.guestName,
        phone: d.phone,
        checkIn: d.checkIn,
        checkOut: d.checkOut,
      }
    );
  }

  function setEdit(d: OtaDraft, patch: Partial<ReturnType<typeof getEdit>>) {
    setDraftEdits({ ...draftEdits, [d.id]: { ...getEdit(d), ...patch } });
  }

  async function ingestEmail(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setErr(""); setMsg("");
    try {
      const res = await fetch("/api/ota/inbound", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rawText: rawEmail }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed.");
      setMsg(data.message);
      setRawEmail("");
      router.refresh();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "Failed.");
    }
    setBusy(false);
  }

  async function actDraft(d: OtaDraft, action: "confirm" | "reject" | "resolve") {
    setBusy(true); setErr(""); setMsg("");
    const ed = getEdit(d);
    try {
      const res = await fetch(`/api/ota/drafts/${d.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, ...ed }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Action failed.");
      setMsg(data.message);
      router.refresh();
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : "Action failed.");
    }
    setBusy(false);
  }

  const pending = drafts.filter((d) => d.status === "pending");

  return (
    <div style={{ display: "grid", gap: 16 }}>
      {alerts.length > 0 && (
        <div className="error">
          <strong>Overbooking / Allotment Alert ({alerts.length} night conflict(s)):</strong>
          <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
            {alerts.slice(0, 5).map((a, i) => (
              <li key={i}>{a.roomTypeName} on {a.date}: {a.reason}</li>
            ))}
          </ul>
        </div>
      )}

      {msg && <div className="success">{msg}</div>}
      {err && <div className="error">{err}</div>}

      <div className="grid two">
        {/* Pending Drafts */}
        <div className="card">
          <h2>OTA Inbox — Pending Drafts ({pending.length})</h2>
          <p className="hint" style={{ marginBottom: 12 }}>
            Staff review and confirm every OTA email before it becomes a reservation. Nothing auto-confirms silently.
          </p>
          {pending.length === 0 ? (
            <p className="hint">No pending OTA drafts.</p>
          ) : (
            <div style={{ display: "grid", gap: 12 }}>
              {pending.map((d) => {
                const ed = getEdit(d);
                return (
                  <div key={d.id} style={{ padding: 14, borderRadius: 12, border: "1px solid var(--line)", background: d.parseError ? "#fff8eb" : "#f9fbf9", display: "grid", gap: 10 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <div>
                        <strong>{d.source}</strong> · <span className={`badge ${d.action === "cancellation" ? "bad" : d.action === "modification" || d.action === "manual" ? "warn" : ""}`}>{d.action}</span>{" "}
                        {d.otaBookingId && <code>#{d.otaBookingId}</code>}
                      </div>
                      <small className="hint">{d.otaRoomName || "No room name"}</small>
                    </div>

                    {d.parseError && <div className="warn-box">{d.parseError}</div>}
                    {d.linkedReservationId && (
                      <div className="warn-box">
                        Linked to existing reservation <code>{d.linkedReservationId.slice(0, 8)}</code> — review and update manually, then mark resolved.
                      </div>
                    )}

                    {d.action !== "cancellation" && (
                      <>
                        <div className="row">
                          <label>Guest name<input value={ed.guestName} onChange={(e) => setEdit(d, { guestName: e.target.value })} /></label>
                          <label>Phone<input value={ed.phone} onChange={(e) => setEdit(d, { phone: e.target.value })} /></label>
                        </div>
                        <div className="row">
                          <label>Check-in<input type="date" value={ed.checkIn} onChange={(e) => setEdit(d, { checkIn: e.target.value })} /></label>
                          <label>Check-out<input type="date" value={ed.checkOut} onChange={(e) => setEdit(d, { checkOut: e.target.value })} /></label>
                        </div>
                        <div className="row">
                          <label>Map to Mehmaan Room Type
                            <select value={ed.roomTypeId} onChange={(e) => setEdit(d, { roomTypeId: e.target.value })}>
                              <option value="">— Select room type —</option>
                              {roomTypes.map((rt) => (
                                <option key={rt.id} value={rt.id}>{rt.name} ({money(rt.baseRate)}/nt)</option>
                              ))}
                            </select>
                          </label>
                          <label>Overbooking override reason (Owner/Manager only)
                            <input value={ed.overrideReason} onChange={(e) => setEdit(d, { overrideReason: e.target.value })} placeholder="Only if overbooked" />
                          </label>
                        </div>
                        <p className="hint">
                          Total: <strong>{money(d.totalPaisa)}</strong> · Est. Commission: <strong>{money(d.commissionPaisa)}</strong>
                        </p>
                      </>
                    )}

                    <details>
                      <summary className="hint" style={{ cursor: "pointer" }}>View original email text</summary>
                      <pre style={{ marginTop: 6, fontSize: 12 }}>{d.rawText}</pre>
                    </details>

                    <div className="actions">
                      <button type="button" className="mini danger" disabled={busy} onClick={() => actDraft(d, "reject")}>Reject</button>
                      {d.linkedReservationId || d.action === "cancellation" ? (
                        <button type="button" className="mini primary-mini" disabled={busy} onClick={() => actDraft(d, "resolve")}>Mark Resolved</button>
                      ) : (
                        <button type="button" className="mini primary-mini" disabled={busy} onClick={() => actDraft(d, "confirm")}>Confirm Booking</button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Inbound Email Forwarding & Test Box */}
        <div style={{ display: "grid", gap: 16, alignContent: "start" }}>
          <div className="card">
            <h2>Forward / Paste OTA Email</h2>
            <p className="hint" style={{ marginBottom: 8 }}>
              Hotel forwarding address: <code>ota+{inboundToken}@inbound.mehmaan.pk</code>
            </p>
            <p className="hint" style={{ marginBottom: 12 }}>
              Webhook endpoint: <code>/api/ota/inbound?token={inboundToken}</code>
            </p>
            <form onSubmit={ingestEmail}>
              <label>Paste Booking.com / Agoda email text
                <textarea rows={5} required value={rawEmail} onChange={(e) => setRawEmail(e.target.value)} placeholder="Booking.com Confirmation&#10;Booking ID: BDC-123456&#10;Guest Name: Demo Guest&#10;Phone: 0300-1234567&#10;Room Type: Deluxe&#10;Check-in: 2026-12-28&#10;Check-out: 2026-12-30&#10;Total: 29000" />
              </label>
              <button type="submit" className="primary" disabled={busy}>Parse into OTA Draft</button>
            </form>
          </div>

          {canManageSettings && (
            <div className="card">
              <h2>Room-Type Mapping</h2>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setBusy(true); setErr(""); setMsg("");
                  const res = await fetch("/api/ota/mappings", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ action: "map_room", channel: mapChannel, otaRoomName: mapOtaName, roomTypeId: mapRtId }),
                  });
                  const data = await res.json().catch(() => ({}));
                  if (!res.ok) setErr(data.error || "Failed.");
                  else { setMsg(data.message); setMapOtaName(""); router.refresh(); }
                  setBusy(false);
                }}
                style={{ gap: 10 }}
              >
                <div className="row">
                  <label>Channel
                    <select value={mapChannel} onChange={(e) => setMapChannel(e.target.value)}>
                      <option>Booking.com</option><option>Agoda</option><option>OTA</option>
                    </select>
                  </label>
                  <label>OTA Room Name<input required value={mapOtaName} onChange={(e) => setMapOtaName(e.target.value)} placeholder="e.g. Deluxe King" /></label>
                </div>
                <label>Mehmaan Room Type
                  <select value={mapRtId} onChange={(e) => setMapRtId(e.target.value)}>
                    {roomTypes.map((rt) => <option key={rt.id} value={rt.id}>{rt.name}</option>)}
                  </select>
                </label>
                <button type="submit" className="mini primary-mini" disabled={busy}>Save Mapping</button>
              </form>
              {mappings.length > 0 && (
                <table style={{ marginTop: 12 }}>
                  <thead><tr><th>Channel</th><th>OTA Room</th><th>Mehmaan Type</th></tr></thead>
                  <tbody>
                    {mappings.map((m) => (
                      <tr key={m.id}>
                        <td>{m.channel}</td>
                        <td>{m.otaRoomName}</td>
                        <td>{roomTypes.find((rt) => rt.id === m.roomTypeId)?.name || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Allotments, Commissions & iCal */}
      {canManageSettings && (
        <div className="grid two">
          <div className="card">
            <h2>OTA Allotments &amp; Commissions</h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy(true); setErr(""); setMsg("");
                const res = await fetch("/api/ota/mappings", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    action: "save_ota_config",
                    bookingComPct: Number(bookingComPct),
                    agodaPct: Number(agodaPct),
                    allotments: roomTypes.map((rt) => ({ roomTypeId: rt.id, otaAllotment: allotments[rt.id] })),
                  }),
                });
                const data = await res.json().catch(() => ({}));
                if (!res.ok) setErr(data.error || "Failed.");
                else { setMsg(data.message); router.refresh(); }
                setBusy(false);
              }}
            >
              <div className="row">
                <label>Booking.com Commission %<input type="number" min="0" max="50" value={bookingComPct} onChange={(e) => setBookingComPct(e.target.value)} /></label>
                <label>Agoda Commission %<input type="number" min="0" max="50" value={agodaPct} onChange={(e) => setAgodaPct(e.target.value)} /></label>
              </div>
              {roomTypes.map((rt) => (
                <label key={rt.id}>OTA Allotment for {rt.name} (blank = all rooms)
                  <input type="number" min="0" value={allotments[rt.id] || ""} onChange={(e) => setAllotments({ ...allotments, [rt.id]: e.target.value })} placeholder="All sellable rooms" />
                </label>
              ))}
              <button type="submit" className="primary" disabled={busy}>Save Allotments &amp; Commissions</button>
            </form>
          </div>

          <div className="card">
            <h2>iCal Availability Feeds (Periodic Sync — Not Instant)</h2>
            <p className="hint" style={{ marginBottom: 12 }}>
              Share export URLs with channels supporting iCal, or paste/sync an external .ics feed to block dates. Regenerating invalidates the old URL.
            </p>
            <div style={{ display: "grid", gap: 12 }}>
              {roomTypes.map((rt) => {
                const blocksCount = icalBlocks.filter((b) => b.roomTypeId === rt.id).length;
                return (
                  <div key={rt.id} style={{ padding: 10, border: "1px solid var(--line)", borderRadius: 10, display: "grid", gap: 8 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <strong>{rt.name}</strong>
                      <span className="badge grey">{blocksCount} iCal block(s)</span>
                    </div>
                    {rt.icalToken ? (
                      <code style={{ fontSize: 11.5, wordBreak: "break-all" }}>
                        /api/ical/{rt.id}?token={rt.icalToken}
                      </code>
                    ) : (
                      <span className="hint">No iCal token yet — click Regenerate.</span>
                    )}
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      <button
                        type="button"
                        className="mini"
                        onClick={async () => {
                          setBusy(true);
                          await fetch("/api/ota/ical", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "regenerate", roomTypeId: rt.id }) });
                          router.refresh();
                          setBusy(false);
                        }}
                      >
                        Regenerate URL
                      </button>
                    </div>
                    <div style={{ display: "flex", gap: 6 }}>
                      <input
                        placeholder="Paste .ics content to import blocks…"
                        value={icsPaste[rt.id] || ""}
                        onChange={(e) => setIcsPaste({ ...icsPaste, [rt.id]: e.target.value })}
                      />
                      <button
                        type="button"
                        className="mini primary-mini"
                        disabled={busy}
                        onClick={async () => {
                          setBusy(true); setErr(""); setMsg("");
                          const res = await fetch("/api/ota/ical", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ action: "sync_now", roomTypeId: rt.id, icsText: icsPaste[rt.id] || undefined }),
                          });
                          const data = await res.json().catch(() => ({}));
                          if (!res.ok) setErr(data.error || "Sync failed.");
                          else { setMsg(data.message); setIcsPaste({ ...icsPaste, [rt.id]: "" }); router.refresh(); }
                          setBusy(false);
                        }}
                      >
                        Sync iCal
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
