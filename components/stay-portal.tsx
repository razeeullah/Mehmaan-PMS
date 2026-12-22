"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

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

export function StayPortalActions({
  reservationId,
  token,
  status,
  initialEmail,
  initialIdType,
  initialIdNumber,
  initialNotes,
  tasks,
}: {
  reservationId: string;
  token?: string;
  status: string;
  initialEmail: string;
  initialIdType: string;
  initialIdNumber: string;
  initialNotes: string;
  tasks: { id: string; category: string; details: string | null; status: string }[];
}) {
  const router = useRouter();
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [foodText, setFoodText] = useState("");

  async function sendRequest(item: string, details?: string) {
    setBusy(true); setMsg(""); setErr("");
    try {
      const data = await postJson(`/api/stay/${reservationId}`, { action: "request", token, item, details });
      setMsg(data.message);
      setFoodText("");
      router.refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed.");
    }
    setBusy(false);
  }

  return (
    <div style={{ display: "grid", gap: 16 }}>
      {msg && <div className="success">{msg}</div>}
      {err && <div className="error">{err}</div>}

      {["confirmed", "checked_in"].includes(status) && (
        <div className="card">
          <h2>Room service &amp; housekeeping</h2>
          <p className="hint" style={{ marginBottom: 12 }}>
            Tap any service below — our team tracks your request live.
          </p>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 12 }}>
            {[
              "Drinking water",
              "Extra towels",
              "Room cleaning",
              "Late checkout request",
              "Airport pickup",
            ].map((item) => (
              <button
                key={item}
                type="button"
                className="mini"
                disabled={busy}
                onClick={() => sendRequest(item)}
              >
                + {item}
              </button>
            ))}
          </div>

          <div style={{ display: "flex", gap: 8 }}>
            <input
              value={foodText}
              onChange={(e) => setFoodText(e.target.value)}
              placeholder="Food / tea order (e.g. 2x Chai, Club Sandwich)…"
            />
            <button
              type="button"
              className="primary"
              style={{ whiteSpace: "nowrap" }}
              disabled={busy || !foodText.trim()}
              onClick={() => sendRequest("Food order", foodText.trim())}
            >
              Order
            </button>
          </div>

          {tasks.length > 0 && (
            <div style={{ marginTop: 14, borderTop: "1px solid var(--line)", paddingTop: 10 }}>
              <h3>Your requests ({tasks.length})</h3>
              <div style={{ display: "grid", gap: 6 }}>
                {tasks.map((t) => (
                  <div key={t.id} style={{ display: "flex", justifyContent: "space-between", fontSize: 13.5 }}>
                    <span>{t.category}{t.details ? ` — ${t.details}` : ""}</span>
                    <span className={`badge ${t.status === "done" ? "" : t.status === "in_progress" ? "warn" : "grey"}`}>
                      {t.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {["confirmed", "checked_in"].includes(status) && (
        <div className="card">
          <h2>Digital check-in (Skip front-desk queue)</h2>
          <p className="hint" style={{ marginBottom: 12 }}>
            Share your CNIC / Passport details ahead of arrival (stored encrypted at rest).
          </p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true); setMsg(""); setErr("");
              const fd = new FormData(e.currentTarget);
              try {
                const data = await postJson(`/api/stay/${reservationId}`, {
                  action: "checkin_details",
                  token,
                  email: fd.get("email"),
                  idType: fd.get("idType"),
                  idNumber: fd.get("idNumber"),
                  notes: fd.get("notes"),
                });
                setMsg(data.message);
                router.refresh();
              } catch (error) {
                setErr(error instanceof Error ? error.message : "Failed.");
              }
              setBusy(false);
            }}
          >
            <div className="row">
              <label>ID Type
                <select name="idType" defaultValue={initialIdType || "CNIC"}>
                  <option value="CNIC">CNIC</option>
                  <option value="Passport">Passport</option>
                </select>
              </label>
              <label>CNIC / Passport Number
                <input name="idNumber" defaultValue={initialIdNumber} placeholder="35202-xxxxxxx-x" />
              </label>
            </div>
            <div className="row">
              <label>Email (for receipt)
                <input name="email" type="email" defaultValue={initialEmail} placeholder="guest@example.com" />
              </label>
              <label>Arrival time / Notes
                <input name="notes" defaultValue={initialNotes} placeholder="e.g. Arriving 4 PM" />
              </label>
            </div>
            <button className="primary" disabled={busy}>
              {busy ? "Saving…" : "Save check-in details"}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
