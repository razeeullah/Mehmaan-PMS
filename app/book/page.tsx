import Link from "next/link";
import { cookies } from "next/headers";
import { repo } from "@/lib/db";
import { ensureSeed } from "@/lib/seed";
import { addDays, money, todayISO } from "@/lib/core";
import { DirectBookWidget } from "@/components/direct-book";

export const dynamic = "force-dynamic";

export default async function BookPage() {
  const hotel = await ensureSeed();
  const roomTypes = await repo.roomTypes(hotel.id);
  const t = todayISO();

  let lastStay: { id: string; name: string; phone: string } | null = null;
  try {
    const raw = (await cookies()).get("mehmaan_last_stay")?.value;
    if (raw) lastStay = JSON.parse(raw);
  } catch {}

  return (
    <div style={{ maxWidth: 1060, margin: "0 auto", padding: "28px 20px" }}>
      <header>
        <div>
          <h1>{hotel.name.replace(" (pilot)", "")}</h1>
          <p>{hotel.city} · {hotel.address} · Direct booking — best rate guaranteed, zero OTA commission</p>
        </div>
        {lastStay && (
          <Link className="mini primary-mini" href={`/stay/${lastStay.id}`}>
            View your booking ({lastStay.name}) →
          </Link>
        )}
      </header>

      <div className="grid two">
        <div className="card">
          <h2>Reserve your stay</h2>
          <DirectBookWidget
            hotelName={hotel.name.replace(" (pilot)", "")}
            hotelWhatsapp={hotel.whatsapp || hotel.phone}
            roomTypes={roomTypes}
            today={t}
            tomorrow={addDays(t, 1)}
            defaultName={lastStay?.name || ""}
            defaultPhone={lastStay?.phone || ""}
          />
        </div>

        <div style={{ display: "grid", gap: 16, alignContent: "start" }}>
          <div className="card">
            <h2>Why book direct?</h2>
            <ul style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 8, fontSize: 14, color: "var(--ink)" }}>
              <li><strong>Instant room hold</strong> — no credit card required online</li>
              <li><strong>Pay at hotel</strong> — Cash, Card, JazzCash, Easypaisa, or Bank transfer</li>
              <li><strong>Transparent live folio</strong> — track every charge and payment online</li>
              <li><strong>Priority requests</strong> — request early check-in or airport pickup</li>
            </ul>
          </div>

          <div className="card">
            <h2>Hotel info &amp; rates</h2>
            <table>
              <tbody>
                {roomTypes.map((type) => (
                  <tr key={type.id}>
                    <td><strong>{type.name}</strong><br /><small className="hint">Sleeps {type.capacity}</small></td>
                    <td style={{ textAlign: "right", fontWeight: 600 }}>{money(type.baseRate)}/night</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="hint" style={{ marginTop: 12 }}>
              Check-in: <strong>{hotel.checkInTime}</strong> · Check-out: <strong>{hotel.checkOutTime}</strong><br />
              WhatsApp Desk: <strong>{hotel.whatsapp || hotel.phone}</strong>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
