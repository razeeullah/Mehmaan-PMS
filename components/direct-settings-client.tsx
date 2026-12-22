"use client";

import { useState } from "react";
import type { DirectBookConfig } from "@/lib/direct-booking";
import type { AbandonedBooking, PromoCode } from "@/lib/db";

type Props = {
  hotelSlug: string;
  initialConfig: DirectBookConfig;
  initialPromos: PromoCode[];
  initialAbandoned: AbandonedBooking[];
  roomTypes: { id: string; name: string }[];
};

export function DirectSettingsClient({
  hotelSlug,
  initialConfig,
  initialPromos,
  initialAbandoned,
  roomTypes,
}: Props) {
  const [cfg, setCfg] = useState<DirectBookConfig>(initialConfig);
  const [promos, setPromos] = useState<PromoCode[]>(initialPromos);
  const [abandoned, setAbandoned] = useState<AbandonedBooking[]>(initialAbandoned);
  const [photosText, setPhotosText] = useState(initialConfig.photos.join("\n"));
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const [promoCode, setPromoCode] = useState("");
  const [promoType, setPromoType] = useState<"percent" | "flat">("percent");
  const [promoVal, setPromoVal] = useState(10);
  const [promoValidTo, setPromoValidTo] = useState("");

  async function saveConfig(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    setErr("");
    const res = await fetch("/api/direct-settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "save_config",
        ...cfg,
        photos: photosText.split("\n").map((s) => s.trim()).filter(Boolean),
      }),
    });
    const data = await res.json();
    if (!res.ok) setErr(data.error || "Failed");
    else setMsg("Direct booking settings saved.");
  }

  async function addPromo(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    setErr("");
    const res = await fetch("/api/direct-settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "create_promo",
        code: promoCode,
        discountType: promoType,
        value: promoVal,
        validTo: promoValidTo || null,
      }),
    });
    const data = await res.json();
    if (!res.ok) setErr(data.error || "Failed");
    else {
      setPromos([data.promo, ...promos]);
      setPromoCode("");
      setMsg("Promo code created.");
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <h1 className="text-xl font-bold text-slate-900">Direct Booking Engine Settings</h1>
        <p className="text-sm text-slate-600">
          Shareable public URL: <code>/book/{hotelSlug}</code> · Zero OTA commission
        </p>
      </div>

      {err && <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-800">{err}</div>}
      {msg && <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs font-semibold text-emerald-900">{msg}</div>}

      <form onSubmit={saveConfig} className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 text-xs">
        <h2 className="text-sm font-bold text-slate-900">Deposit, Tax, Policy &amp; Photos</h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label className="block font-semibold">
            Deposit Rule
            <select value={cfg.depositRule} onChange={(e) => setCfg({ ...cfg, depositRule: e.target.value as DirectBookConfig["depositRule"] })} className="mt-1 w-full rounded border px-2 py-1.5">
              <option value="none">None (Pay at hotel)</option>
              <option value="first_night">First Night</option>
              <option value="percent">% of Total</option>
            </select>
          </label>
          <label className="block font-semibold">
            Deposit % (if % rule)
            <input type="number" min={0} max={100} value={cfg.depositPercent} onChange={(e) => setCfg({ ...cfg, depositPercent: Number(e.target.value) })} className="mt-1 w-full rounded border px-2 py-1.5" />
          </label>
          <label className="block font-semibold">
            Payment Gateway Link (optional)
            <input type="url" value={cfg.paymentGatewayUrl} onChange={(e) => setCfg({ ...cfg, paymentGatewayUrl: e.target.value })} placeholder="https://..." className="mt-1 w-full rounded border px-2 py-1.5" />
          </label>
          <label className="block font-semibold">
            Tax (%)
            <input type="number" step="0.1" min={0} max={100} value={cfg.taxPct} onChange={(e) => setCfg({ ...cfg, taxPct: Number(e.target.value) })} className="mt-1 w-full rounded border px-2 py-1.5" />
          </label>
          <label className="block font-semibold">
            Service Charge (%)
            <input type="number" step="0.1" min={0} max={100} value={cfg.serviceChargePct} onChange={(e) => setCfg({ ...cfg, serviceChargePct: Number(e.target.value) })} className="mt-1 w-full rounded border px-2 py-1.5" />
          </label>
          <label className="block font-semibold">
            Google Maps Link
            <input type="url" value={cfg.mapUrl} onChange={(e) => setCfg({ ...cfg, mapUrl: e.target.value })} placeholder="https://maps.google.com/..." className="mt-1 w-full rounded border px-2 py-1.5" />
          </label>
        </div>

        <label className="block font-semibold">
          Cancellation Policy
          <input type="text" value={cfg.cancellationPolicy} onChange={(e) => setCfg({ ...cfg, cancellationPolicy: e.target.value })} className="mt-1 w-full rounded border px-2 py-1.5" />
        </label>

        <label className="block font-semibold">
          Hotel Photo URLs (one per line)
          <textarea rows={3} value={photosText} onChange={(e) => setPhotosText(e.target.value)} className="mt-1 w-full rounded border p-2" />
        </label>

        <button type="submit" className="rounded-lg bg-slate-900 px-4 py-2 font-bold text-white">
          Save Direct Settings
        </button>
      </form>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 text-xs">
          <h2 className="text-sm font-bold text-slate-900">Promo Codes ({promos.length})</h2>
          <form onSubmit={addPromo} className="flex flex-wrap gap-2">
            <input required value={promoCode} onChange={(e) => setPromoCode(e.target.value)} placeholder="CODE" className="w-24 rounded border px-2 py-1.5 uppercase" />
            <select value={promoType} onChange={(e) => setPromoType(e.target.value as "percent" | "flat")} className="rounded border px-2 py-1.5">
              <option value="percent">%</option>
              <option value="flat">Rs Flat</option>
            </select>
            <input type="number" min={1} value={promoVal} onChange={(e) => setPromoVal(Number(e.target.value))} className="w-20 rounded border px-2 py-1.5" />
            <input type="date" value={promoValidTo} onChange={(e) => setPromoValidTo(e.target.value)} className="rounded border px-2 py-1.5" />
            <button type="submit" className="rounded bg-slate-900 px-3 py-1.5 font-bold text-white">Add</button>
          </form>
          <div className="space-y-1.5">
            {promos.map((p) => (
              <div key={p.id} className="flex justify-between rounded border px-3 py-2">
                <span><strong>{p.code}</strong> ({p.discountType === "percent" ? `${p.value}%` : `Rs ${p.value}`}) {p.validTo ? `· until ${p.validTo}` : ""}</span>
                <span>Used {p.usedCount}/{p.maxUses}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 text-xs">
          <h2 className="text-sm font-bold text-slate-900">Consented Abandoned Checkouts ({abandoned.filter((a) => a.status === "abandoned").length})</h2>
          <p className="text-slate-500">Prepared for manual one-tap WhatsApp follow-up only (no automatic spam).</p>
          <div className="space-y-2">
            {abandoned.filter((a) => a.status === "abandoned").map((a) => {
              const rtName = roomTypes.find((r) => r.id === a.roomTypeId)?.name || "room";
              const waMsg = encodeURIComponent(`Assalam-o-Alaikum ${a.guestName || ""}! Need help completing your ${rtName} booking (${a.checkIn} to ${a.checkOut})? Reply here anytime.`);
              return (
                <div key={a.id} className="flex items-center justify-between rounded border bg-slate-50 p-2.5">
                  <div>
                    <strong>{a.guestName || "Guest"}</strong> · {a.phone}<br />
                    <span className="text-slate-500">{a.checkIn} → {a.checkOut}</span>
                  </div>
                  <div className="flex gap-1.5">
                    <a href={`https://wa.me/${a.phone.replace(/\D/g, "")}?text=${waMsg}`} target="_blank" rel="noreferrer" className="rounded bg-emerald-700 px-2.5 py-1 font-bold text-white">
                      WhatsApp
                    </a>
                    <button
                      type="button"
                      onClick={async () => {
                        await fetch("/api/direct-settings", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ action: "update_abandoned", id: a.id, status: "dismissed" }),
                        });
                        setAbandoned(abandoned.filter((x) => x.id !== a.id));
                      }}
                      className="rounded border px-2 py-1"
                    >
                      Dismiss
                    </button>
                  </div>
                </div>
              );
            })}
            {abandoned.filter((a) => a.status === "abandoned").length === 0 && (
              <p className="text-slate-400">No pending abandoned checkouts.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
