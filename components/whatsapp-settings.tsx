"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  DEFAULT_TEMPLATES_EN,
  DEFAULT_TEMPLATES_ROMAN_UR,
  renderWhatsAppTemplate,
  TEMPLATE_META,
  type TemplateKey,
  type TemplateMap,
} from "@/lib/whatsapp-templates";

export function WhatsAppSettingsPanel({
  canEdit,
  initialConfig,
  initialTemplates,
  hotelName,
}: {
  canEdit: boolean;
  initialConfig: {
    whatsapp: string;
    wifiSsid: string;
    wifiPassword: string;
    breakfastTime: string;
    googleReviewUrl: string;
    paymentAccountDetails: string;
  };
  initialTemplates: TemplateMap;
  hotelName: string;
}) {
  const router = useRouter();
  const [cfg, setCfg] = useState(initialConfig);
  const [templates, setTemplates] = useState<TemplateMap>(initialTemplates);
  const [activeKey, setActiveKey] = useState<TemplateKey>("confirmation");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const syntheticVars: Record<string, string> = {
    guestName: "Demo Guest",
    hotelName: hotelName.replace(" (pilot)", ""),
    roomType: "Deluxe",
    roomNumber: "201",
    checkIn: "2026-12-23",
    checkOut: "2026-12-25",
    total: "Rs 29,000",
    paid: "Rs 10,000",
    balance: "Rs 19,000",
    roomCharges: "Rs 29,000",
    extras: "Rs 0",
    paymentsByMethod: "Cash Rs 10,000",
    hotelWhatsapp: cfg.whatsapp,
    wifiSsid: cfg.wifiSsid,
    wifiPassword: cfg.wifiPassword,
    breakfastTime: cfg.breakfastTime,
    reviewUrl: cfg.googleReviewUrl,
    paymentDetails: cfg.paymentAccountDetails,
    portalUrl: "https://mehmaan.example/stay/demo-id",
  };

  const activeMeta = TEMPLATE_META.find((t) => t.key === activeKey)!;
  const previewText = renderWhatsAppTemplate(templates[activeKey], syntheticVars);

  async function saveSettings(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setMsg(""); setErr("");
    try {
      const res = await fetch("/api/hotel/whatsapp-settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...cfg, templates }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Failed to save.");
      setMsg(data.message);
      router.refresh();
    } catch (error) {
      setErr(error instanceof Error ? error.message : "Save failed.");
    }
    setBusy(false);
  }

  return (
    <div className="card" style={{ marginBottom: 16 }}>
      <div className="toolbar">
        <div>
          <h2 style={{ margin: 0 }}>WhatsApp Settings &amp; Editable Templates</h2>
          <p className="hint">Human-approved wa.me deep links. Missing optional fields are omitted automatically.</p>
        </div>
        {canEdit && (
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            <button type="button" className="mini" onClick={() => setTemplates({ ...DEFAULT_TEMPLATES_EN })}>
              Load English Defaults
            </button>
            <button type="button" className="mini" onClick={() => setTemplates({ ...DEFAULT_TEMPLATES_ROMAN_UR })}>
              Load Roman Urdu Defaults
            </button>
          </div>
        )}
      </div>

      {msg && <div className="success" style={{ marginBottom: 12 }}>{msg}</div>}
      {err && <div className="error" style={{ marginBottom: 12 }}>{err}</div>}

      <form onSubmit={saveSettings}>
        <div className="grid two">
          <div style={{ display: "grid", gap: 10 }}>
            <div className="row">
              <label>Hotel WhatsApp Number
                <input disabled={!canEdit} value={cfg.whatsapp} onChange={(e) => setCfg({ ...cfg, whatsapp: e.target.value })} placeholder="03xx-xxxxxxx" />
              </label>
              <label>Breakfast Timing (optional)
                <input disabled={!canEdit} value={cfg.breakfastTime} onChange={(e) => setCfg({ ...cfg, breakfastTime: e.target.value })} placeholder="7:30 AM – 10:30 AM" />
              </label>
            </div>
            <div className="row">
              <label>Wi-Fi Name / SSID (optional)
                <input disabled={!canEdit} value={cfg.wifiSsid} onChange={(e) => setCfg({ ...cfg, wifiSsid: e.target.value })} placeholder="Hotel_Guest_WiFi" />
              </label>
              <label>Wi-Fi Password (optional)
                <input disabled={!canEdit} value={cfg.wifiPassword} onChange={(e) => setCfg({ ...cfg, wifiPassword: e.target.value })} placeholder="Wi-Fi password" />
              </label>
            </div>
            <label>Google Review Link (optional)
              <input disabled={!canEdit} value={cfg.googleReviewUrl} onChange={(e) => setCfg({ ...cfg, googleReviewUrl: e.target.value })} placeholder="https://g.page/r/..." />
            </label>
            <label>Payment Account Details for Reminders (optional)
              <input disabled={!canEdit} value={cfg.paymentAccountDetails} onChange={(e) => setCfg({ ...cfg, paymentAccountDetails: e.target.value })} placeholder="JazzCash / Easypaisa / Bank IBAN" />
            </label>
          </div>

          <div style={{ display: "grid", gap: 10 }}>
            <div className="tabs">
              {TEMPLATE_META.map((t) => (
                <button
                  key={t.key}
                  type="button"
                  className={`tab ${activeKey === t.key ? "active" : ""}`}
                  onClick={() => setActiveKey(t.key)}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <label>
              Template body ({activeMeta.label})
              <textarea
                rows={6}
                disabled={!canEdit}
                value={templates[activeKey]}
                onChange={(e) => setTemplates({ ...templates, [activeKey]: e.target.value })}
              />
            </label>
            <p className="hint" style={{ fontSize: 12 }}>
              Variables: {activeMeta.variables.map((v) => `{{${v}}}`).join(", ")}
            </p>
            <div>
              <strong style={{ fontSize: 13 }}>Live Preview (synthetic guest data):</strong>
              <pre style={{ marginTop: 6, fontSize: 13 }}>{previewText}</pre>
            </div>
          </div>
        </div>

        {canEdit && (
          <div className="actions" style={{ marginTop: 12 }}>
            <button type="submit" className="primary" disabled={busy}>
              {busy ? "Saving…" : "Save WhatsApp Settings & Templates"}
            </button>
          </div>
        )}
      </form>
    </div>
  );
}
