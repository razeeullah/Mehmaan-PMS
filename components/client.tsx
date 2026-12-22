"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { FolioModal, type FolioReservation } from "./folio-modal";
import { WhatsAppModal } from "./whatsapp-modal";
import { clearTenantOfflineStorage, getActiveOfflineContext, getOutbox, queueOfflineAction } from "@/lib/offline-store";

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

export function LogoutButton() {
  const router = useRouter();
  return (
    <button
      className="ghost"
      onClick={async () => {
        const ctx = getActiveOfflineContext();
        if (ctx) {
          const pending = getOutbox(ctx.hotelId, ctx.userId);
          if (pending.length > 0 && !confirm(`You have ${pending.length} unsynced offline change(s). Logging out will wipe local cache and unsynced changes. Continue?`)) {
            return;
          }
          clearTenantOfflineStorage(ctx.hotelId, ctx.userId);
        }
        await postJson("/api/logout", {});
        router.push("/login");
        router.refresh();
      }}
    >
      Log out
    </button>
  );
}

export function LoginForm() {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <form onSubmit={async (e) => {
      e.preventDefault(); setBusy(true); setError("");
      const fd = new FormData(e.currentTarget);
      try {
        await postJson("/api/login", { email: fd.get("email"), password: fd.get("password") });
        router.push("/"); router.refresh();
      } catch (err) { setError(err instanceof Error ? err.message : "Login failed."); }
      setBusy(false);
    }} style={{ display: "grid", gap: 14 }}>
      {error && <div className="error">{error}</div>}
      <label>Email<input name="email" type="email" required placeholder="you@hotel.pk" /></label>
      <label>Password<input name="password" type="password" required placeholder="••••••••" /></label>
      <button className="primary" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
    </form>
  );
}

export function ReservationActions({
  reservation,
  balance,
}: {
  reservation: FolioReservation;
  balance: number;
}) {
  const router = useRouter();
  const [showFolio, setShowFolio] = useState(false);
  const [showWa, setShowWa] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function act(action: string) {
    if (action === "checkin" && (reservation.room.housekeeping === "dirty" || reservation.room.maintenance)) {
      if (!confirm(`Room ${reservation.room.number} is marked ${reservation.room.maintenance ? "Maintenance" : "Dirty"}. Check in anyway?`)) return;
    }
    if (action === "checkout" && balance > 0 &&
      !confirm(`Guest still owes Rs ${Math.round(balance / 100).toLocaleString("en-PK")}. Check out anyway?`)) return;
    if (action === "cancel" && !confirm(`Cancel booking for ${reservation.guest.name}?`)) return;

    setBusy(true); setErr("");
    if (typeof navigator !== "undefined" && !navigator.onLine && (action === "checkin" || action === "checkout")) {
      queueOfflineAction(action, `${reservation.guest.name} (Room ${reservation.room.number})`, { reservationId: reservation.id });
      setErr("Queued offline — will sync automatically.");
      setBusy(false);
      return;
    }
    try {
      await postJson(`/api/reservations/${reservation.id}/action`, { action });
      router.refresh();
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Failed.");
    }
    setBusy(false);
  }

  return (
    <span style={{ display: "inline-flex", flexWrap: "wrap", alignItems: "center", gap: 2 }}>
      {reservation.status === "confirmed" && (
        <button className="mini primary-mini" disabled={busy} onClick={() => act("checkin")}>Check in</button>
      )}
      {reservation.status === "checked_in" && (
        <button className="mini primary-mini" disabled={busy} onClick={() => act("checkout")}>Check out</button>
      )}
      <button className="mini" onClick={() => setShowFolio(true)}>Folio</button>
      <button className="mini" onClick={() => setShowWa(true)}>WhatsApp</button>
      {reservation.status === "confirmed" && (
        <button className="mini danger" disabled={busy} onClick={() => act("cancel")}>Cancel</button>
      )}
      {err && <span className="hint" style={{ color: "var(--red)", marginLeft: 4 }}>{err}</span>}
      {showFolio && <FolioModal reservation={reservation} onClose={() => setShowFolio(false)} />}
      {showWa && (
        <WhatsAppModal
          reservationId={reservation.id}
          defaultTemplate={
            reservation.status === "checked_in"
              ? "welcome"
              : reservation.status === "checked_out"
              ? "checkout_bill"
              : "confirmation"
          }
          onClose={() => setShowWa(false)}
        />
      )}
    </span>
  );
}

export function HousekeepingButton({ id, current }: { id: string; current: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const next = current === "dirty" ? "clean" : current === "clean" ? "inspected" : "dirty";
  return (
    <button
      className={current === "dirty" ? "mini primary-mini" : "mini"}
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        if (typeof navigator !== "undefined" && !navigator.onLine) {
          queueOfflineAction("housekeeping", `Room marked ${next}`, { roomId: id, status: next });
          setBusy(false);
          return;
        }
        try { await postJson(`/api/rooms/${id}/housekeeping`, { status: next }); router.refresh(); }
        finally { setBusy(false); }
      }}
    >
      Mark {next}
    </button>
  );
}

export function MaintenanceButton({ id, maintenance }: { id: string; maintenance: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  return (
    <button
      className={maintenance ? "mini primary-mini" : "mini danger"}
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try { await postJson(`/api/rooms/${id}/maintenance`, { maintenance: !maintenance }); router.refresh(); }
        finally { setBusy(false); }
      }}
    >
      {maintenance ? "Restore room" : "Maintenance"}
    </button>
  );
}

export function BookingForm({
  roomTypes,
  today,
  tomorrow,
  endpoint,
  source,
  allowSourceSelect = false,
  allowCustomRate = false,
}: {
  roomTypes: { id: string; name: string; baseRate: number }[];
  today: string;
  tomorrow: string;
  endpoint: string;
  source: string;
  allowSourceSelect?: boolean;
  allowCustomRate?: boolean;
}) {
  const router = useRouter();
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [checkIn, setCheckIn] = useState(today);
  const [checkOut, setCheckOut] = useState(tomorrow);
  const [roomTypeId, setRoomTypeId] = useState(roomTypes[0]?.id || "");
  const [customRate, setCustomRate] = useState("");

  const selectedType = roomTypes.find((t) => t.id === roomTypeId) || roomTypes[0];
  const nights = Math.max(0, Math.round((new Date(checkOut + "T00:00:00").getTime() - new Date(checkIn + "T00:00:00").getTime()) / 86400000));
  const effectiveRateRs = Number(customRate) > 0 ? Number(customRate) : Math.round((selectedType?.baseRate || 0) / 100);
  const estTotalRs = nights > 0 ? nights * effectiveRateRs : 0;

  return (
    <form onSubmit={async (e) => {
      e.preventDefault(); setMsg(""); setError(""); setBusy(true);
      const form = e.currentTarget;
      const fd = new FormData(form);
      try {
        const data = await postJson(endpoint, {
          guestName: fd.get("guestName"),
          phone: fd.get("phone"),
          checkIn,
          checkOut,
          roomTypeId,
          guests: Number(fd.get("guests")),
          source: allowSourceSelect ? fd.get("source") : source,
          customRate: allowCustomRate && customRate ? Number(customRate) : undefined,
        });
        setMsg(data.message || "Booking created.");
        form.reset();
        setCheckIn(today);
        setCheckOut(tomorrow);
        setCustomRate("");
        router.refresh();
      } catch (err) { setError(err instanceof Error ? err.message : "Failed."); }
      setBusy(false);
    }} style={{ display: "grid", gap: 12 }}>
      {msg && <div className="success">{msg}</div>}
      {error && <div className="error">{error}</div>}
      <label>Guest name<input name="guestName" required placeholder="Full name" /></label>
      <label>Phone / WhatsApp<input name="phone" required placeholder="03xx-xxxxxxx" /></label>
      <div className="row">
        <label>Check-in<input type="date" name="checkIn" required value={checkIn} onChange={(e) => setCheckIn(e.target.value)} /></label>
        <label>Check-out<input type="date" name="checkOut" required value={checkOut} onChange={(e) => setCheckOut(e.target.value)} /></label>
      </div>
      <div className="row">
        <label>Room type
          <select name="roomTypeId" value={roomTypeId} onChange={(e) => setRoomTypeId(e.target.value)}>
            {roomTypes.map((t) => (
              <option key={t.id} value={t.id}>{t.name} — Rs {Math.round(t.baseRate / 100).toLocaleString("en-PK")}/night</option>
            ))}
          </select>
        </label>
        <label>Guests<input type="number" name="guests" min="1" max="10" defaultValue={2} /></label>
      </div>
      {(allowSourceSelect || allowCustomRate) && (
        <div className="row">
          {allowSourceSelect && (
            <label>Booking source
              <select name="source" defaultValue={source}>
                <option value="Walk-in">Walk-in</option>
                <option value="Phone">Phone</option>
                <option value="WhatsApp">WhatsApp</option>
                <option value="Booking.com">Booking.com</option>
                <option value="Agoda">Agoda</option>
                <option value="Corporate">Corporate</option>
                <option value="Direct website">Direct website</option>
              </select>
            </label>
          )}
          {allowCustomRate && (
            <label>Negotiated rate (Rs/night, optional)
              <input
                type="number"
                min="1"
                value={customRate}
                onChange={(e) => setCustomRate(e.target.value)}
                placeholder={String(Math.round((selectedType?.baseRate || 0) / 100))}
              />
            </label>
          )}
        </div>
      )}
      {nights > 0 && (
        <div className="hint" style={{ background: "#f4faf7", padding: "8px 12px", borderRadius: 10, border: "1px solid var(--line)" }}>
          Stay summary: <strong>{nights} night{nights === 1 ? "" : "s"}</strong> · Est. room total{" "}
          <strong>Rs {estTotalRs.toLocaleString("en-PK")}</strong>
        </div>
      )}
      <button className="primary" disabled={busy}>{busy ? "Creating…" : "Create booking"}</button>
    </form>
  );
}

export function WhatsAppDraft() {
  const [message, setMessage] = useState("");
  const [draft, setDraft] = useState("Reply draft will appear here.");
  const [copied, setCopied] = useState(false);

  async function generate(text?: string) {
    const q = text ?? message;
    if (text) setMessage(text);
    try {
      const data = await postJson("/api/ai/whatsapp", { message: q });
      setDraft(data.draft);
      setCopied(false);
    } catch (err) {
      setDraft(err instanceof Error ? err.message : "Failed.");
    }
  }

  return (
    <div style={{ display: "grid", gap: 10 }}>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        <button className="mini" type="button" onClick={() => generate("Assalam-o-Alaikum, room rates kitne hain?")}>Rates?</button>
        <button className="mini" type="button" onClick={() => generate("Tonight koi room available hai?")}>Tonight availability?</button>
        <button className="mini" type="button" onClick={() => generate("Hotel location kahan hai?")}>Location?</button>
      </div>
      <label>Guest message
        <textarea rows={3} value={message} onChange={(e) => setMessage(e.target.value)}
          placeholder="Assalam-o-Alaikum, room available hai? Price kitna hai?" />
      </label>
      <div style={{ display: "flex", gap: 8 }}>
        <button className="primary" type="button" onClick={() => generate()}>Draft reply</button>
        <button
          className="ghost"
          type="button"
          onClick={() => {
            navigator.clipboard?.writeText(draft);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          }}
        >
          {copied ? "Copied!" : "Copy reply"}
        </button>
      </div>
      <pre>{draft}</pre>
    </div>
  );
}

export function RateApproveButton({
  roomTypeId,
  suggestedPaisa,
  disabled,
}: {
  roomTypeId: string;
  suggestedPaisa: number;
  disabled: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  if (disabled) return <span className="badge grey">No change</span>;
  if (done) return <span className="badge">Applied</span>;

  return (
    <button
      className="mini primary-mini"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          await postJson("/api/rates", { roomTypeId, baseRatePaisa: suggestedPaisa });
          setDone(true);
          router.refresh();
        } finally {
          setBusy(false);
        }
      }}
    >
      {busy ? "Applying…" : "Apply rate"}
    </button>
  );
}
