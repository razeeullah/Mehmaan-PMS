"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { WhatsAppLog } from "@/lib/db";

export function WhatsAppInbox({ logs }: { logs: WhatsAppLog[] }) {
  const router = useRouter();
  const [phone, setPhone] = useState(logs[0]?.phone || "");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  async function sendReply(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setMsg("");
    const res = await fetch("/api/whatsapp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "reply", phone, message }),
    });
    if (res.ok) {
      setMessage("");
      setMsg("Human reply logged/sent (automation paused for this guest).");
      router.refresh();
    }
    setBusy(false);
  }

  async function toggleTakeover(targetPhone: string, takeover: boolean) {
    setBusy(true);
    await fetch("/api/whatsapp", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "takeover", phone: targetPhone, takeover }),
    });
    router.refresh();
    setBusy(false);
  }

  return (
    <div className="grid two">
      <div className="card">
        <h2>WhatsApp Automation &amp; Message Log ({logs.length})</h2>
        {logs.length === 0 ? (
          <p className="hint">No WhatsApp messages logged yet. Check in or check out a guest to trigger automated templates.</p>
        ) : (
          <div style={{ display: "grid", gap: 10 }}>
            {logs.map((l) => (
              <div key={l.id} style={{ padding: 12, border: "1px solid var(--line)", borderRadius: 12, background: l.humanTakeover ? "#fffaf0" : "#f9fbf9" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 6 }}>
                  <div>
                    <strong>{l.phone}</strong> · <span className="badge grey">{l.template}</span>{" "}
                    <span className={`badge ${l.status === "sent_meta_api" ? "" : l.status === "paused_human_takeover" ? "warn" : "brass"}`}>
                      {l.status}
                    </span>
                  </div>
                  <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                    <small className="hint">{l.createdAt.slice(0, 16).replace("T", " ")}</small>
                    <button
                      type="button"
                      className="mini"
                      disabled={busy}
                      onClick={() => toggleTakeover(l.phone, l.humanTakeover !== 1)}
                    >
                      {l.humanTakeover === 1 ? "Resume AI" : "Human Takeover"}
                    </button>
                  </div>
                </div>
                <pre style={{ fontSize: 13, padding: 10 }}>{l.message}</pre>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="card" style={{ alignSelf: "start" }}>
        <h2>Human Takeover Reply</h2>
        <p className="hint" style={{ marginBottom: 12 }}>
          Sending a manual reply pauses automated AI messages for this guest until resumed. AI never confirms payments by itself.
        </p>
        {msg && <div className="success" style={{ marginBottom: 10 }}>{msg}</div>}
        <form onSubmit={sendReply}>
          <label>Guest WhatsApp Phone
            <input required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="03xx-xxxxxxx" />
          </label>
          <label>Message
            <textarea rows={4} required value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Assalam-o-Alaikum, how can I help you?" />
          </label>
          <button className="primary" disabled={busy}>Send Human Reply</button>
        </form>
      </div>
    </div>
  );
}
