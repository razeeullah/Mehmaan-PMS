"use client";

import { useState } from "react";
import { siteConfig } from "@/lib/site-config";

export function TrialForm() {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [submitted, setSubmitted] = useState<{
    name: string;
    hotelName: string;
    rooms: string;
    city: string;
    whatsapp: string;
  } | null>(null);

  if (submitted) {
    const waText = encodeURIComponent(
      `Assalam-o-Alaikum! I requested a Mehmaan PMS trial/demo:\n` +
      `Name: ${submitted.name}\n` +
      `Hotel: ${submitted.hotelName}\n` +
      `Rooms: ${submitted.rooms}\n` +
      `City: ${submitted.city}\n` +
      `My WhatsApp: ${submitted.whatsapp}`
    );
    return (
      <div style={{ display: "grid", gap: 14 }}>
        <div className="success">
          <strong>Shukriya, {submitted.name}!</strong> Your trial request for <strong>{submitted.hotelName}</strong> is saved.
        </div>
        <p className="hint">
          Want an immediate walkthrough? Tap below to message our support team directly on WhatsApp ({siteConfig.supportHours}).
        </p>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <a
            className="primary"
            href={`https://wa.me/${siteConfig.supportWhatsapp}?text=${waText}`}
            target="_blank"
            rel="noreferrer"
          >
            Open WhatsApp with details →
          </a>
          <button type="button" className="ghost" onClick={() => setSubmitted(null)}>
            Submit another request
          </button>
        </div>
      </div>
    );
  }

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true); setErr("");
        const fd = new FormData(e.currentTarget);
        const payload = {
          name: String(fd.get("name") || ""),
          hotelName: String(fd.get("hotelName") || ""),
          rooms: String(fd.get("rooms") || ""),
          city: String(fd.get("city") || ""),
          whatsapp: String(fd.get("whatsapp") || ""),
        };
        try {
          const res = await fetch("/api/leads", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(data.error || "Could not submit request.");
          setSubmitted(payload);
        } catch (error) {
          setErr(error instanceof Error ? error.message : "Failed to submit.");
        }
        setBusy(false);
      }}
    >
      {err && <div className="error">{err}</div>}
      <div className="row">
        <label>Your name<input name="name" required placeholder="e.g. Tariq Mahmood" /></label>
        <label>Hotel name<input name="hotelName" required placeholder="e.g. Pine View Hotel" /></label>
      </div>
      <div className="row">
        <label>Number of rooms
          <select name="rooms" defaultValue="10-20 rooms">
            <option value="10-20 rooms">10–20 rooms</option>
            <option value="21-50 rooms">21–50 rooms</option>
            <option value="51-100 rooms">51–100 rooms</option>
          </select>
        </label>
        <label>City<input name="city" required placeholder="e.g. Murree, Swat, Lahore" /></label>
      </div>
      <label>WhatsApp number<input name="whatsapp" required placeholder="03xx-xxxxxxx" /></label>
      <button type="submit" className="primary" disabled={busy}>
        {busy ? "Sending…" : "Request Free Trial / Demo"}
      </button>
      <p className="hint">No credit card required. We reply on WhatsApp in Urdu or English.</p>
    </form>
  );
}
