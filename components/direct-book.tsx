"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { money } from "@/lib/core";
import type { DirectPackage, DirectQuote } from "@/lib/direct-booking";

type RoomTypeItem = {
  id: string;
  name: string;
  baseRate: number;
  capacity: number;
};

type Confirmation = {
  reservationId: string;
  roomNumber: string;
  roomTypeName: string;
  totalPaisa: number;
  nights: number;
  depositPaisa: number;
  paymentConfigured: boolean;
  checkIn: string;
  checkOut: string;
  guestName: string;
};

function waNumber(phone: string) {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("0")) return "92" + digits.slice(1);
  if (digits.startsWith("92")) return digits;
  return digits;
}

export function DirectBookWidget({
  hotelSlug,
  hotelName,
  hotelWhatsapp,
  googleReviewUrl,
  paymentAccountDetails,
  paymentGatewayUrl,
  cancellationPolicy,
  packages,
  roomTypes,
  today,
  tomorrow,
  defaultName = "",
  defaultPhone = "",
}: {
  hotelSlug?: string;
  hotelName: string;
  hotelWhatsapp: string;
  googleReviewUrl?: string | null;
  paymentAccountDetails?: string | null;
  paymentGatewayUrl?: string;
  cancellationPolicy?: string;
  packages?: DirectPackage[];
  roomTypes: RoomTypeItem[];
  today: string;
  tomorrow: string;
  defaultName?: string;
  defaultPhone?: string;
}) {
  const [lang, setLang] = useState<"en" | "ur">("en");
  const [checkIn, setCheckIn] = useState(today);
  const [checkOut, setCheckOut] = useState(tomorrow);
  const [roomTypeId, setRoomTypeId] = useState(roomTypes[0]?.id || "");
  const [guests, setGuests] = useState(2);
  const [packageId, setPackageId] = useState("");
  const [promoCode, setPromoCode] = useState("");
  const [promoError, setPromoError] = useState("");

  const [guestName, setGuestName] = useState(defaultName);
  const [phone, setPhone] = useState(defaultPhone);
  const [notes, setNotes] = useState("");
  const [followupConsent, setFollowupConsent] = useState(false);

  const [availMap, setAvailMap] = useState<Record<string, number>>({});
  const [quote, setQuote] = useState<DirectQuote | null>(null);
  const [holdId, setHoldId] = useState<string | null>(null);
  const [holdExpiresAt, setHoldExpiresAt] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmed, setConfirmed] = useState<Confirmation | null>(null);

  useEffect(() => {
    if (!checkIn || !checkOut || checkOut <= checkIn) return;
    let active = true;
    const qs = new URLSearchParams({ checkIn, checkOut });
    if (hotelSlug) qs.set("hotelSlug", hotelSlug);
    fetch(`/api/availability?${qs.toString()}`)
      .then((r) => r.json())
      .then((data) => {
        if (!active || !data.availability) return;
        const next: Record<string, number> = {};
        for (const row of data.availability) next[row.roomTypeId] = row.available;
        setAvailMap(next);
      })
      .catch(() => {});
    return () => { active = false; };
  }, [checkIn, checkOut, hotelSlug]);

  async function refreshQuote(nextPromo = promoCode, nextPkg = packageId) {
    if (!roomTypeId || !checkIn || !checkOut || checkOut <= checkIn) return;
    setPromoError("");
    const res = await fetch("/api/book", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "quote",
        hotelSlug,
        roomTypeId,
        checkIn,
        checkOut,
        promoCode: nextPromo || undefined,
        packageId: nextPkg || undefined,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setPromoError(data.error || "Invalid quote");
      setQuote(null);
      return;
    }
    setQuote(data.quote);
  }

  useEffect(() => {
    refreshQuote(promoCode, packageId);
    setHoldId(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomTypeId, checkIn, checkOut, packageId]);

  const selected = roomTypes.find((t) => t.id === roomTypeId) || roomTypes[0];
  const isSoldOut = availMap[roomTypeId] === 0;

  async function createHoldStep(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const res = await fetch("/api/book", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "hold",
          hotelSlug,
          roomTypeId,
          checkIn,
          checkOut,
          guests,
          promoCode: promoCode || undefined,
          packageId: packageId || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not place hold.");
      setHoldId(data.holdId);
      setHoldExpiresAt(data.expiresAt);
      setQuote(data.quote);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not place hold.");
    } finally {
      setBusy(false);
    }
  }

  async function confirmBooking() {
    setError("");
    setBusy(true);
    try {
      const res = await fetch("/api/book", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "confirm",
          hotelSlug,
          holdId,
          guestName,
          phone,
          checkIn,
          checkOut,
          roomTypeId,
          guests,
          notes,
          promoCode: promoCode || undefined,
          packageId: packageId || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Booking failed.");
      setConfirmed({
        reservationId: data.reservationId,
        roomNumber: data.roomNumber,
        roomTypeName: data.roomTypeName,
        totalPaisa: data.totalPaisa,
        nights: data.nights,
        depositPaisa: data.depositPaisa,
        paymentConfigured: data.paymentConfigured,
        checkIn,
        checkOut,
        guestName,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Booking failed.");
    } finally {
      setBusy(false);
    }
  }

  async function saveAbandonedConsent() {
    if (!phone.trim() || !followupConsent) return;
    await fetch("/api/book", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "abandon",
        hotelSlug,
        guestName,
        phone,
        checkIn,
        checkOut,
        roomTypeId,
        consent: true,
      }),
    });
  }

  const inquiryWaText = encodeURIComponent(
    `Assalam-o-Alaikum ${hotelName}! Mujhe ${checkIn} se ${checkOut} tak ${selected?.name || "room"} (${guests} guests) ki booking karni hai.`
  );
  const waHref = `https://wa.me/${waNumber(hotelWhatsapp)}?text=${inquiryWaText}`;

  if (confirmed) {
    const confWaText = encodeURIComponent(
      `Assalam-o-Alaikum ${hotelName}! Direct booking ref #${confirmed.reservationId.slice(0, 8).toUpperCase()}:\n` +
      `Name: ${confirmed.guestName}\nRoom: ${confirmed.roomTypeName} (#${confirmed.roomNumber})\n` +
      `Dates: ${confirmed.checkIn} → ${confirmed.checkOut} (${confirmed.nights} nt)\nTotal: ${money(confirmed.totalPaisa)}`
    );
    return (
      <div className="space-y-4">
        <div className="success">
          <strong>{lang === "ur" ? "Booking Confirm Ho Gayi!" : "Booking Confirmed!"}</strong> Ref #{confirmed.reservationId.slice(0, 8).toUpperCase()}
        </div>
        <div className="summary-strip">
          <div><small>Room</small><strong>{confirmed.roomTypeName} (#{confirmed.roomNumber})</strong></div>
          <div><small>Dates</small><strong>{confirmed.checkIn} → {confirmed.checkOut}</strong></div>
          <div><small>Total</small><strong>{money(confirmed.totalPaisa)}</strong></div>
        </div>
        {confirmed.depositPaisa > 0 && paymentAccountDetails && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs">
            <strong>Deposit ({money(confirmed.depositPaisa)}):</strong> Pay directly to hotel account:
            <pre className="mt-1 whitespace-pre-wrap font-sans">{paymentAccountDetails}</pre>
            {paymentGatewayUrl && (
              <a href={paymentGatewayUrl} target="_blank" rel="noreferrer" className="mt-2 inline-block font-bold underline">
                Open Hotel Payment Link →
              </a>
            )}
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <a href={`https://wa.me/${waNumber(hotelWhatsapp)}?text=${confWaText}`} target="_blank" rel="noreferrer" className="rounded-lg bg-emerald-700 px-4 py-2 text-xs font-bold text-white">
            Confirm on WhatsApp
          </a>
          <Link href={`/stay/${confirmed.reservationId}`} className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-bold">
            Open Stay Portal
          </Link>
          {googleReviewUrl && (
            <a href={googleReviewUrl} target="_blank" rel="noreferrer" className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-bold">
              Google Hotel Profile
            </a>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex gap-1.5">
          <button type="button" onClick={() => setLang("en")} className={`rounded px-2.5 py-1 text-xs font-bold ${lang === "en" ? "bg-slate-900 text-white" : "border"}`}>
            English
          </button>
          <button type="button" onClick={() => setLang("ur")} className={`rounded px-2.5 py-1 text-xs font-bold ${lang === "ur" ? "bg-slate-900 text-white" : "border"}`}>
            Roman Urdu
          </button>
        </div>
        <a href={waHref} target="_blank" rel="noreferrer" className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white">
          WhatsApp par booking karein
        </a>
      </div>

      {error && <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-800">{error}</div>}

      <form onSubmit={createHoldStep} className="space-y-3">
        <div className="grid grid-cols-2 gap-2">
          <label className="text-xs font-semibold">
            {lang === "ur" ? "Check-in Tareekh" : "Check-in"}
            <input type="date" required value={checkIn} min={today} onChange={(e) => setCheckIn(e.target.value)} className="mt-1 w-full rounded border px-2 py-1.5 text-sm" />
          </label>
          <label className="text-xs font-semibold">
            {lang === "ur" ? "Check-out Tareekh" : "Check-out"}
            <input type="date" required value={checkOut} min={checkIn} onChange={(e) => setCheckOut(e.target.value)} className="mt-1 w-full rounded border px-2 py-1.5 text-sm" />
          </label>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <label className="text-xs font-semibold">
            {lang === "ur" ? "Kamray ki Qisam" : "Room Type"}
            <select value={roomTypeId} onChange={(e) => setRoomTypeId(e.target.value)} className="mt-1 w-full rounded border px-2 py-1.5 text-sm">
              {roomTypes.map((rt) => {
                const av = availMap[rt.id];
                const tag = av === undefined ? "" : av === 0 ? " (SOLD OUT)" : ` (${av} left)`;
                return (
                  <option key={rt.id} value={rt.id} disabled={av === 0}>
                    {rt.name} — {money(rt.baseRate)}/nt{tag}
                  </option>
                );
              })}
            </select>
          </label>
          <label className="text-xs font-semibold">
            {lang === "ur" ? "Mehmaan" : "Guests"}
            <input type="number" min={1} max={10} value={guests} onChange={(e) => setGuests(Number(e.target.value))} className="mt-1 w-full rounded border px-2 py-1.5 text-sm" />
          </label>
        </div>

        {packages && packages.length > 0 && (
          <label className="block text-xs font-semibold">
            {lang === "ur" ? "Package (Optional)" : "Add Package (Optional)"}
            <select value={packageId} onChange={(e) => setPackageId(e.target.value)} className="mt-1 w-full rounded border px-2 py-1.5 text-sm">
              <option value="">Room Only</option>
              {packages.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} (+Rs {p.pricePerNightRs}/nt) — {p.description}
                </option>
              ))}
            </select>
          </label>
        )}

        <div className="flex items-end gap-2">
          <label className="flex-1 text-xs font-semibold">
            Promo Code
            <input value={promoCode} onChange={(e) => setPromoCode(e.target.value)} placeholder="e.g. WINTER10" className="mt-1 w-full rounded border px-2 py-1.5 text-sm uppercase" />
          </label>
          <button type="button" onClick={() => refreshQuote(promoCode, packageId)} className="rounded border px-3 py-2 text-xs font-bold">
            Apply
          </button>
        </div>
        {promoError && <p className="text-xs font-semibold text-rose-700">{promoError}</p>}

        {quote && (
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-1">
            <div className="flex justify-between"><span>Room ({quote.nights} nights)</span><strong>{money(quote.baseRoomPaisa)}</strong></div>
            {quote.packagePaisa > 0 && <div className="flex justify-between"><span>Package ({quote.packageName})</span><strong>{money(quote.packagePaisa)}</strong></div>}
            {quote.discountPaisa > 0 && <div className="flex justify-between text-emerald-700"><span>Promo ({quote.promoCode})</span><strong>-{money(quote.discountPaisa)}</strong></div>}
            {quote.taxPaisa > 0 && <div className="flex justify-between"><span>Taxes</span><strong>{money(quote.taxPaisa)}</strong></div>}
            {quote.servicePaisa > 0 && <div className="flex justify-between"><span>Service Charge</span><strong>{money(quote.servicePaisa)}</strong></div>}
            <div className="flex justify-between border-t border-slate-200 pt-1 text-sm font-bold">
              <span>{lang === "ur" ? "Kul Raqam (Upfront Total)" : "Full PKR Total"}</span>
              <span>{money(quote.totalPaisa)}</span>
            </div>
            <div className="text-[11px] text-slate-600">
              {quote.paymentConfigured && quote.depositPaisa > 0
                ? `Deposit required: ${money(quote.depositPaisa)} (paid directly to hotel account)`
                : "No online payment configured — request booking and hotel confirms on WhatsApp with payment details."}
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <label className="text-xs font-semibold">
            {lang === "ur" ? "Aapka Naam *" : "Full Name *"}
            <input required value={guestName} onChange={(e) => setGuestName(e.target.value)} className="mt-1 w-full rounded border px-2 py-1.5 text-sm" />
          </label>
          <label className="text-xs font-semibold">
            {lang === "ur" ? "WhatsApp Number *" : "WhatsApp Number *"}
            <input required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="03001234567" className="mt-1 w-full rounded border px-2 py-1.5 text-sm" />
          </label>
        </div>

        <label className="block text-xs font-semibold">
          {lang === "ur" ? "Khaas Request (Optional)" : "Special Requests (Optional)"}
          <input value={notes} onChange={(e) => setNotes(e.target.value)} className="mt-1 w-full rounded border px-2 py-1.5 text-sm" />
        </label>

        <label className="flex items-center gap-2 text-xs text-slate-600">
          <input type="checkbox" checked={followupConsent} onChange={(e) => setFollowupConsent(e.target.checked)} onBlur={saveAbandonedConsent} />
          {lang === "ur" ? "Agar booking adhoori reh jaye to WhatsApp par madad bhejein" : "Send me one WhatsApp follow-up if I don't finish booking"}
        </label>

        {cancellationPolicy && <p className="text-[11px] text-slate-500">Policy: {cancellationPolicy}</p>}

        {!holdId ? (
          <button type="submit" disabled={busy || isSoldOut || !quote} className="w-full rounded-xl bg-slate-900 py-3 text-sm font-bold text-white disabled:opacity-50">
            {isSoldOut ? "Sold Out for Selected Dates" : lang === "ur" ? "Kamra Hold Karein (15 min)" : "Lock Room & Review Deposit"}
          </button>
        ) : (
          <div className="space-y-2 rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-xs">
            <div>Room held until <strong>{holdExpiresAt?.slice(11, 16)} UTC</strong>.</div>
            <button type="button" disabled={busy} onClick={confirmBooking} className="w-full rounded-xl bg-emerald-700 py-3 text-sm font-bold text-white">
              {lang === "ur" ? "Booking Confirm Karein" : "Confirm Direct Booking"}
            </button>
          </div>
        )}
      </form>
    </div>
  );
}
