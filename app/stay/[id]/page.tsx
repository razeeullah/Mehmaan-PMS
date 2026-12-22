import { notFound } from "next/navigation";
import { repo } from "@/lib/db";
import { folioTotals, money, nightsBetween } from "@/lib/core";
import { StayPortalActions } from "@/components/stay-portal";

export const dynamic = "force-dynamic";

export default async function StayPortalPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const reservation = await repo.reservationPublicById(id);
  if (!reservation) notFound();

  const hotel = await repo.hotelById(reservation.hotelId);
  const guest = await repo.guestById(reservation.guestId);
  const room = await repo.roomById(reservation.hotelId, reservation.roomId);
  const roomType = room ? await repo.roomTypeById(reservation.hotelId, room.roomTypeId) : undefined;
  if (!hotel || !guest || !room || !roomType) notFound();

  const charges = (await repo.charges(hotel.id)).filter((c) => c.reservationId === reservation.id);
  const payments = (await repo.payments(hotel.id)).filter((p) => p.reservationId === reservation.id);
  const { charges: totalCharges, paid, balance } = folioTotals({
    ...reservation,
    charges,
    payments,
  });
  const nights = nightsBetween(reservation.checkIn, reservation.checkOut);
  const statusLabel: Record<string, string> = {
    confirmed: "Confirmed",
    checked_in: "Checked in",
    checked_out: "Checked out",
    cancelled: "Cancelled",
  };

  return (
    <div style={{ maxWidth: 960, margin: "0 auto", padding: "28px 20px", display: "grid", gap: 18 }}>
      <header style={{ marginBottom: 0 }}>
        <div>
          <h1>{hotel.name.replace(" (pilot)", "")} · Stay Portal</h1>
          <p>{hotel.address} · Check-in {hotel.checkInTime} / Check-out {hotel.checkOutTime}</p>
        </div>
        <span className={`badge ${reservation.status === "checked_in" ? "" : reservation.status === "confirmed" ? "warn" : "grey"}`}>
          {statusLabel[reservation.status] || reservation.status}
        </span>
      </header>

      <div className="summary-strip">
        <div>
          <small>Guest &amp; Room</small>
          <strong>{guest.name} · Room {room.number} ({roomType.name})</strong>
        </div>
        <div>
          <small>Stay Dates</small>
          <strong>{reservation.checkIn} → {reservation.checkOut} ({nights} night{nights === 1 ? "" : "s"})</strong>
        </div>
        <div>
          <small>Balance Due</small>
          <strong style={{ color: balance > 0 ? "var(--red)" : "var(--green)" }}>
            {balance > 0 ? money(balance) : "Settled"}
          </strong>
        </div>
      </div>

      <div className="grid two">
        <div className="card">
          <h2>Your Live Bill (Folio)</h2>
          <div style={{ display: "grid", gap: 14 }}>
            <div>
              <h3>Charges ({money(totalCharges)})</h3>
              <table>
                <tbody>
                  {charges.map((c) => (
                    <tr key={c.id}>
                      <td>{c.label}</td>
                      <td style={{ textAlign: "right", fontWeight: 600 }}>{money(c.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div>
              <h3>Payments ({money(paid)})</h3>
              {payments.length === 0 ? (
                <p className="hint">No payments recorded yet. Pay at hotel via Cash, Card, JazzCash, or Easypaisa.</p>
              ) : (
                <table>
                  <tbody>
                    {payments.map((p) => (
                      <tr key={p.id}>
                        <td>{p.method}</td>
                        <td style={{ textAlign: "right", fontWeight: 600, color: "var(--green)" }}>{money(p.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>

        <StayPortalActions
          reservationId={reservation.id}
          status={reservation.status}
          initialEmail={guest.email || ""}
          initialIdType={guest.idType || "CNIC"}
          initialIdNumber={guest.idNumber || ""}
          initialNotes={reservation.notes || ""}
        />
      </div>
    </div>
  );
}
