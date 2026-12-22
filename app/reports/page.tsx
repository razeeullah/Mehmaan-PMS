import { requireSession } from "@/lib/auth";
import { getHotelState } from "@/lib/data";
import { addDays, folioTotals, kpis, money, nightsBetween, todayISO } from "@/lib/core";
import { PageHeader } from "@/components/server";

export const dynamic = "force-dynamic";

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  const session = await requireSession(["OWNER", "MANAGER", "FRONT_DESK", "ACCOUNTANT"]);
  const { month: qMonth } = await searchParams;
  const { hotel, rooms, reservations, audit } = await getHotelState(session.hotelId);
  const t = todayISO();
  const month = qMonth && /^\d{4}-\d{2}$/.test(qMonth) ? qMonth : t.slice(0, 7);
  const monthStart = `${month}-01`;
  const monthEnd = `${month}-31`;

  const k = kpis(rooms, reservations, t);

  const monthRes = reservations.filter(
    (r) => r.status !== "cancelled" && r.checkIn <= monthEnd && r.checkOut >= monthStart
  );

  const bySource: Record<string, number> = {};
  const byMethod: Record<string, number> = {};
  const commissionByChannel: Record<string, { gross: number; commission: number }> = {};
  let monthlyRevenue = 0;
  let totalCollected = 0;
  let roomNightsSold = 0;

  monthRes.forEach((r) => {
    const { charges } = folioTotals(r);
    monthlyRevenue += charges;
    roomNightsSold += Math.max(1, nightsBetween(r.checkIn, r.checkOut));
    bySource[r.source] = (bySource[r.source] || 0) + charges;
    if ((r.commissionPaisa || 0) > 0 || ["Booking.com", "Agoda", "OTA"].includes(r.source)) {
      const cur = commissionByChannel[r.source] || { gross: 0, commission: 0 };
      cur.gross += charges;
      cur.commission += r.commissionPaisa || 0;
      commissionByChannel[r.source] = cur;
    }
    r.payments.forEach((p) => {
      byMethod[p.method] = (byMethod[p.method] || 0) + p.amount;
      totalCollected += p.amount;
    });
  });

  const sellableRooms = rooms.filter((r) => !r.maintenance).length;
  const availableRoomNights = sellableRooms * 30;
  const monthlyOccPct = availableRoomNights ? Math.min(100, Math.round((roomNightsSold / availableRoomNights) * 100)) : 0;
  const monthlyAdr = roomNightsSold ? Math.round(monthlyRevenue / roomNightsSold) : 0;
  const monthlyRevpar = availableRoomNights ? Math.round(monthlyRevenue / availableRoomNights) : 0;

  const unpaidCheckouts = reservations.filter(
    (r) => r.status === "checked_out" && folioTotals(r).balance > 0
  );
  const discounts = reservations.flatMap((r) =>
    r.charges
      .filter((c) => c.amount < 0)
      .map((c) => ({ guest: r.guest.name, room: r.room.number, label: c.label, amount: Math.abs(c.amount) }))
  );

  const maxSource = Math.max(1, ...Object.values(bySource));
  const maxMethod = Math.max(1, ...Object.values(byMethod));

  return (
    <>
      <PageHeader
        title="Financial Reports & Register"
        meta={`${hotel.name} · Month: ${month} · Retention policy: ${hotel.idRetentionDays ?? 90} days`}
        action={
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <a className="ghost" href={`/api/reports/export?month=${month}`}>Export Excel (CSV)</a>
            <a className="primary" href={`/api/reports/register?from=${monthStart}&to=${t}&output=print`} target="_blank" rel="noreferrer">
              PDF Guest Register
            </a>
          </div>
        }
      />

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="toolbar" style={{ marginBottom: 12 }}>
          <h2 style={{ margin: 0 }}>Monthly Financial Summary ({month})</h2>
          <form method="GET" style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <input type="month" name="month" defaultValue={month} style={{ width: "auto" }} />
            <button className="mini primary-mini" type="submit">Load Month</button>
          </form>
        </div>
        <div className="grid kpis">
          <div className="kpi"><small>Monthly Revenue</small><strong>{money(monthlyRevenue)}</strong><span>{monthRes.length} active/completed stays</span></div>
          <div className="kpi"><small>Monthly Occupancy</small><strong>{monthlyOccPct}%</strong><span>{roomNightsSold} room-nights sold</span></div>
          <div className="kpi"><small>Monthly ADR</small><strong>{money(monthlyAdr)}</strong><span>Avg daily rate</span></div>
          <div className="kpi"><small>Monthly RevPAR</small><strong>{money(monthlyRevpar)}</strong><span>Tonight occ: {k.occupancyPct}%</span></div>
          {Object.keys(commissionByChannel).length > 0 && (
            <div style={{ marginTop: 14, borderTop: "1px solid var(--line)", paddingTop: 10 }}>
              <h3>OTA Commission Payable ({month})</h3>
              <table>
                <thead><tr><th>Channel</th><th>Gross</th><th>Commission</th><th>Net</th></tr></thead>
                <tbody>
                  {Object.entries(commissionByChannel).map(([ch, val]) => (
                    <tr key={ch}>
                      <td>{ch}</td>
                      <td>{money(val.gross)}</td>
                      <td style={{ color: "var(--red)" }}>{money(val.commission)}</td>
                      <td><strong>{money(val.gross - val.commission)}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <div className="grid two">
        <div className="card">
          <h2>Payment method reconciliation ({month})</h2>
          <p className="hint" style={{ marginBottom: 12 }}>
            Total collected across all methods: <strong>{money(totalCollected)}</strong>
          </p>
          {Object.keys(byMethod).length === 0 ? (
            <p className="hint">No payments recorded for {month}.</p>
          ) : (
            Object.entries(byMethod).map(([method, value]) => (
              <div key={method} style={{ marginBottom: 10 }}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14, marginBottom: 4 }}>
                  <strong>{method}</strong>
                  <span>{money(value)}</span>
                </div>
                <div className="bar"><i style={{ width: `${Math.round((value / maxMethod) * 100)}%` }} /></div>
              </div>
            ))
          )}
        </div>

        <div className="card">
          <h2>Source-wise revenue ({month})</h2>
          {Object.keys(bySource).length === 0 ? (
            <p className="hint">No bookings for {month}.</p>
          ) : (
            Object.entries(bySource).map(([source, value]) => (
              <div key={source} style={{ marginBottom: 10 }}>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14, marginBottom: 4 }}>
                  <strong>{source}</strong>
                  <span>{money(value)}</span>
                </div>
                <div className="bar"><i style={{ width: `${Math.round((value / maxSource) * 100)}%` }} /></div>
              </div>
            ))
          )}
          {Object.keys(commissionByChannel).length > 0 && (
            <div style={{ marginTop: 14, borderTop: "1px solid var(--line)", paddingTop: 10 }}>
              <h3>OTA Commission Payable ({month})</h3>
              <table>
                <thead><tr><th>Channel</th><th>Gross</th><th>Commission</th><th>Net</th></tr></thead>
                <tbody>
                  {Object.entries(commissionByChannel).map(([ch, val]) => (
                    <tr key={ch}>
                      <td>{ch}</td>
                      <td>{money(val.gross)}</td>
                      <td style={{ color: "var(--red)" }}>{money(val.commission)}</td>
                      <td><strong>{money(val.gross - val.commission)}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <div className="grid two" style={{ marginTop: 16 }}>
        <div className="card">
          <h2>Police / Guest Register Export</h2>
          <p className="hint" style={{ marginBottom: 12 }}>
            Export guest register (Name, Encrypted-at-rest CNIC/Passport, Phone, Room, Check-in/Out) for any date range.
          </p>
          <form action="/api/reports/register" method="GET" target="_blank" style={{ display: "grid", gap: 10 }}>
            <div className="row">
              <label>From<input type="date" name="from" defaultValue={addDays(t, -30)} required /></label>
              <label>To<input type="date" name="to" defaultValue={t} required /></label>
            </div>
            <label>Format
              <select name="format" defaultValue={hotel.registerFormat || "standard"}>
                <option value="standard">Standard Hotel Register</option>
                <option value="police">Police Form Register (with Guest Count &amp; Status)</option>
              </select>
            </label>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button className="mini primary-mini" type="submit" name="output" value="csv">Download Excel (CSV)</button>
              <button className="mini" type="submit" name="output" value="print">Printable PDF View</button>
            </div>
          </form>
        </div>

        <div className="card">
          <h2>Owner control &amp; leakage alerts</h2>
          {unpaidCheckouts.length === 0 && discounts.length === 0 ? (
            <div className="success">No unpaid checkouts or discounts flagged.</div>
          ) : (
            <div style={{ display: "grid", gap: 8 }}>
              {unpaidCheckouts.map((r) => (
                <div key={r.id} className="error">
                  Unpaid checkout: <strong>{r.guest.name}</strong> (Room {r.room.number}) — {money(folioTotals(r).balance)} due
                </div>
              ))}
              {discounts.map((d, i) => (
                <div key={i} className="warn-box">
                  Discount granted: <strong>{d.guest}</strong> (Room {d.room}) — {money(d.amount)} ({d.label})
                </div>
              ))}
            </div>
          )}
          {Object.keys(commissionByChannel).length > 0 && (
            <div style={{ marginTop: 14, borderTop: "1px solid var(--line)", paddingTop: 10 }}>
              <h3>OTA Commission Payable ({month})</h3>
              <table>
                <thead><tr><th>Channel</th><th>Gross</th><th>Commission</th><th>Net</th></tr></thead>
                <tbody>
                  {Object.entries(commissionByChannel).map(([ch, val]) => (
                    <tr key={ch}>
                      <td>{ch}</td>
                      <td>{money(val.gross)}</td>
                      <td style={{ color: "var(--red)" }}>{money(val.commission)}</td>
                      <td><strong>{money(val.gross - val.commission)}</strong></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <h2>Audit log</h2>
        <table>
          <thead><tr><th>When</th><th>Who</th><th>Action</th></tr></thead>
          <tbody>
            {audit.map((a) => (
              <tr key={a.id}>
                <td>{a.createdAt.toISOString().slice(0, 16).replace("T", " ")}</td>
                <td>{a.actorName || "System"}</td>
                <td>{a.action}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
