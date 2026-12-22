import { requireSession } from "@/lib/auth";
import { getHotelState } from "@/lib/data";
import { money, ownerBriefing, pricingSuggestions, todayISO } from "@/lib/core";
import { PageHeader } from "@/components/server";
import { RateApproveButton, WhatsAppDraft } from "@/components/client";

export const dynamic = "force-dynamic";

export default async function AiPage() {
  const session = await requireSession(["OWNER", "MANAGER", "FRONT_DESK"]);
  const { hotel, roomTypes, rooms, reservations } = await getHotelState(session.hotelId);
  const t = todayISO();
  const pricing = pricingSuggestions(roomTypes, rooms, reservations, t);
  const canApproveRates = ["OWNER", "MANAGER"].includes(session.role);

  const upsellCandidates = reservations.filter(
    (r) =>
      ["confirmed", "checked_in"].includes(r.status) &&
      r.checkIn <= t &&
      t < r.checkOut &&
      !r.charges.some((c) => /breakfast|late checkout/i.test(c.label))
  );

  return (
    <>
      <PageHeader title="AI Assistant" meta={`${hotel.name} · ${t}`} />
      <div className="grid two">
        <div className="card">
          <h2>WhatsApp AI front desk</h2>
          <p className="hint" style={{ marginBottom: 12 }}>
            Type or pick a guest message. The draft uses live availability and rates, and never confirms a booking or payment by itself.
          </p>
          <WhatsAppDraft />
        </div>

        <div style={{ display: "grid", gap: 16, alignContent: "start" }}>
          <div className="card">
            <h2>AI owner briefing</h2>
            <pre>{ownerBriefing(hotel.name, rooms, reservations, t)}</pre>
          </div>
          <div className="card">
            <h2>Smart upsells today ({upsellCandidates.length})</h2>
            <p className="hint" style={{ marginBottom: 10 }}>
              In-house/arriving guests without breakfast or late-checkout on their folio:
            </p>
            {upsellCandidates.length === 0 ? (
              <p className="hint">All current guests already have add-ons or no active stays today.</p>
            ) : (
              <div style={{ display: "grid", gap: 8 }}>
                {upsellCandidates.slice(0, 4).map((r) => {
                  const digits = r.guest.phone.replace(/\D/g, "");
                  const wa = digits.startsWith("0") ? "92" + digits.slice(1) : digits;
                  const msg = encodeURIComponent(
                    `Assalam-o-Alaikum ${r.guest.name}! Would you like to add breakfast or a late checkout to Room ${r.room.number}? Let us know!`
                  );
                  return (
                    <div key={r.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 10px", background: "#f6f8f6", borderRadius: 10 }}>
                      <div>
                        <strong>{r.guest.name}</strong> <span className="hint">· Room {r.room.number}</span>
                      </div>
                      <a className="mini" href={`https://wa.me/${wa}?text=${msg}`} target="_blank" rel="noreferrer">
                        Send offer
                      </a>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <h2>AI pricing assistant</h2>
        <table>
          <thead>
            <tr>
              <th>Room type</th>
              <th>Occupancy</th>
              <th>Current</th>
              <th>Suggested</th>
              <th>Why</th>
              {canApproveRates && <th>Action</th>}
            </tr>
          </thead>
          <tbody>
            {pricing.map((p) => (
              <tr key={p.roomType}>
                <td><strong>{p.roomType}</strong></td>
                <td>{p.occupancyPct}%</td>
                <td>{money(p.current)}</td>
                <td><strong>{money(p.suggested)}</strong></td>
                <td>{p.reason}</td>
                {canApproveRates && (
                  <td>
                    <RateApproveButton
                      roomTypeId={p.roomTypeId}
                      suggestedPaisa={p.suggested}
                      disabled={p.suggested === p.current}
                    />
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        <p className="hint" style={{ marginTop: 10 }}>
          {canApproveRates
            ? "Owner/Manager can apply suggested rates with one click (logged in Audit log)."
            : "Suggestions only — Owner or Manager approves before any rate changes."}
        </p>
      </div>
    </>
  );
}
