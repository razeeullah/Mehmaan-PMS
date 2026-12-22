import { folioTotals, money, nightsBetween } from "@/lib/core";
import { ReservationActions } from "./client";
import type { FolioReservation } from "./folio-modal";

export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = {
    confirmed: "Confirmed",
    checked_in: "Checked in",
    checked_out: "Checked out",
    cancelled: "Cancelled",
  };
  const cls = status === "checked_in" ? "" : status === "confirmed" ? "warn" : "grey";
  return <span className={`badge ${cls}`}>{map[status] || status}</span>;
}

export function ReservationTable({
  reservations,
  actions,
}: {
  reservations: FolioReservation[];
  actions: boolean;
}) {
  if (!reservations.length) return <p className="hint">No reservations match this view.</p>;
  return (
    <div style={{ overflowX: "auto" }}>
      <table>
        <thead>
          <tr>
            <th>Guest</th>
            <th>Room</th>
            <th>Stay</th>
            <th>Status</th>
            <th>Balance</th>
            {actions && <th>Actions</th>}
          </tr>
        </thead>
        <tbody>
          {reservations.map((r) => {
            const balance = folioTotals(r as never).balance;
            const hkCls = r.room.housekeeping === "dirty" ? "bad" : r.room.housekeeping === "clean" ? "warn" : "";
            return (
              <tr key={r.id}>
                <td>
                  <strong>{r.guest.name}</strong>
                  <br />
                  <small className="hint">{r.guest.phone} · {r.source}</small>
                </td>
                <td>
                  <strong>{r.room.number}</strong>{" "}
                  {r.status === "confirmed" && (
                    <span className={`badge ${hkCls}`} style={{ fontSize: 10.5, padding: "2px 6px" }}>
                      {r.room.maintenance ? "Maint" : r.room.housekeeping}
                    </span>
                  )}
                  <br />
                  <small className="hint">{r.room.roomType.name}</small>
                </td>
                <td>
                  {r.checkIn} → {r.checkOut}
                  <br />
                  <small className="hint">{nightsBetween(r.checkIn, r.checkOut)} night(s), {r.guests} guest(s)</small>
                </td>
                <td><StatusBadge status={r.status} /></td>
                <td>
                  {balance > 0 ? (
                    <span className="badge bad">{money(balance)} due</span>
                  ) : (
                    <span className="badge">Settled</span>
                  )}
                </td>
                {actions && (
                  <td>
                    <ReservationActions reservation={r} balance={balance} />
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function PageHeader({
  title,
  meta,
  action,
}: {
  title: string;
  meta: string;
  action?: React.ReactNode;
}) {
  return (
    <header>
      <div>
        <h1>{title}</h1>
        <p>{meta}</p>
      </div>
      {action && <div>{action}</div>}
    </header>
  );
}
