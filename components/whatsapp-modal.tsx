"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  renderWhatsAppTemplate,
  TEMPLATE_META,
  type TemplateKey,
  type TemplateMap,
} from "@/lib/whatsapp-templates";

type ContextResponse = {
  reservationId: string | null;
  guestName: string;
  phone: string;
  phoneCheck: { valid: boolean; normalized: string; error?: string };
  templates: TemplateMap;
  vars: Record<string, string>;
};

export function WhatsAppModal({
  reservationId,
  guestId,
  defaultTemplate = "confirmation",
  onClose,
}: {
  reservationId?: string;
  guestId?: string;
  defaultTemplate?: TemplateKey;
  onClose: () => void;
}) {
  const router = useRouter();
  const [ctx, setCtx] = useState<ContextResponse | null>(null);
  const [loadErr, setLoadErr] = useState("");
  const [templateKey, setTemplateKey] = useState<TemplateKey>(defaultTemplate);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const qs = reservationId ? `reservationId=${reservationId}` : `guestId=${guestId}`;
    fetch(`/api/whatsapp/context?${qs}`)
      .then((r) => r.json().then((d) => ({ ok: r.ok, d })))
      .then(({ ok, d }) => {
        if (!ok) { setLoadErr(d.error || "Could not load WhatsApp context."); return; }
        setCtx(d);
        setMessage(renderWhatsAppTemplate(d.templates[defaultTemplate], d.vars));
      })
      .catch(() => setLoadErr("Failed to load WhatsApp context."));
  }, [reservationId, guestId, defaultTemplate]);

  function switchTemplate(nextKey: TemplateKey) {
    setTemplateKey(nextKey);
    if (ctx) {
      setMessage(renderWhatsAppTemplate(ctx.templates[nextKey], ctx.vars));
    }
  }

  async function handleSend() {
    if (!ctx) return;
    setBusy(true); setErr("");
    try {
      const res = await fetch("/api/whatsapp/log", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reservationId: ctx.reservationId,
          guestName: ctx.guestName,
          phone: ctx.phone,
          templateType: templateKey,
          message,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Could not prepare WhatsApp link.");
      window.open(data.waUrl, "_blank", "noopener,noreferrer");
      router.refresh();
      onClose();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed.");
    }
    setBusy(false);
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" style={{ width: "min(560px, 95vw)" }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div>
            <h2>Send on WhatsApp {ctx ? `· ${ctx.guestName}` : ""}</h2>
            <p className="hint">Review or edit the message before opening WhatsApp (human-approved).</p>
          </div>
          <button type="button" className="mini" onClick={onClose}>Close</button>
        </div>

        {loadErr && <div className="error">{loadErr}</div>}
        {err && <div className="error">{err}</div>}

        {ctx && (
          <>
            {!ctx.phoneCheck.valid ? (
              <div className="error">{ctx.phoneCheck.error}</div>
            ) : (
              <div className="hint" style={{ background: "#f4faf7", padding: "8px 12px", borderRadius: 10, border: "1px solid var(--line)" }}>
                Recipient: <strong>{ctx.phone}</strong> → <code>+{ctx.phoneCheck.normalized}</code>
              </div>
            )}

            <label>Message template
              <select value={templateKey} onChange={(e) => switchTemplate(e.target.value as TemplateKey)}>
                {TEMPLATE_META.map((t) => (
                  <option key={t.key} value={t.key}>{t.label}</option>
                ))}
              </select>
            </label>

            <label>Preview &amp; edit message
              <textarea rows={7} value={message} onChange={(e) => setMessage(e.target.value)} />
            </label>

            <div className="actions">
              <button
                type="button"
                className="ghost"
                onClick={() => {
                  navigator.clipboard?.writeText(message);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1800);
                }}
              >
                {copied ? "Copied!" : "Copy text"}
              </button>
              <button
                type="button"
                className="primary"
                disabled={busy || !ctx.phoneCheck.valid || !message.trim()}
                onClick={handleSend}
              >
                {busy ? "Opening…" : "Open WhatsApp & Log"}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
