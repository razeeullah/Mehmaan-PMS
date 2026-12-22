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
  status,
  initialEmail,
  initialIdType,
  initialIdNumber,
  initialNotes,
}: {
  reservationId: string;
  status: string;
  initialEmail: string;
  initialIdType: string;
  initialIdNumber: string;
  initialNotes: string;
}) {
  const router = useRouter();
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function sendRequest(item: string) {
    setBusy(true); setMsg(""); setErr("");
    try {
      const data = await postJson(`/api/stay/${reservationId}`, { action: "request", item });
      setMsg(data.message);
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
          <h2>Quick guest requests</h2>
          <p className="hint" style={{ marginBottom: 12 }}>
            Need something? Tap once and our front desk &amp; housekeeping team will be notified immediately.
          </p>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {[
              "Room cleaning",
              "Extra towels & water",
              "Late checkout request",
              "Airport pickup",
              "Tea / Coffee service",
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
        </div>
      )}

      {["confirmed", "checked_in"].includes(status) && (
        <div className="card">
          <h2>Digital check-in (Skip front-desk queue)</h2>
          <p className="hint" style={{ marginBottom: 12 }}>
            Share your CNIC / Passport details ahead of arrival for faster key handover.
          </p>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true); setMsg(""); setErr("");
              const fd = new FormData(e.currentTarget);
              try {
                const data = await postJson(`/api/stay/${reservationId}`, {
                  action: "checkin_details",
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
