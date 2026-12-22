import { requireSession } from "@/lib/auth";
import { getHotelState } from "@/lib/data";
import { folioTotals, kpis, money, todayISO } from "@/lib/core";
import { PageHeader } from "@/components/server";

export const dynamic = "force-dynamic";

export default async function ReportsPage() {
  const session = await requireSession(["OWNER", "MANAGER", "FRONT_DESK", "ACCOUNTANT"]);
  const { hotel, rooms, reservations, audit } = await getHotelState(session.hotelId);
  const t = todayISO();
  const k = kpis(rooms, reservations, t);

  const bySource: Record<string, number> = {};
  const byMethod: Record<string, number> = {};
  let totalCollected = 0;

  reservations.filter((r) => r.status !== "cancelled").forEach((r) => {
    bySource[r.source] = (bySource[r.source] || 0) + folioTotals(r).charges;
    r.payments.forEach((p) => {
      byMethod[p.method] = (byMethod[p.method] || 0) + p.amount;
      totalCollected += p.amount;
    });
  });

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
        title="Reports & Reconciliation"
        meta={`${hotel.name} · ${t}`}
        action={
          <a className="primary" href="/api/reports/export">Export CSV</a>
        }
      />

      <div className="grid two">
        <div className="card">
          <h2>Payment method reconciliation</h2>
          <p className="hint" style={{ marginBottom: 12 }}>
            Total collected across all methods: <strong>{money(totalCollected)}</strong>
          </p>
          {Object.keys(byMethod).length === 0 ? (
            <p className="hint">No payments recorded yet.</p>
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
          <h2>Revenue by booking source</h2>
          {Object.entries(bySource).map(([source, value]) => (
            <div key={source} style={{ marginBottom: 10 }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14, marginBottom: 4 }}>
                <strong>{source}</strong>
                <span>{money(value)}</span>
              </div>
              <div className="bar"><i style={{ width: `${Math.round((value / maxSource) * 100)}%` }} /></div>
            </div>
          ))}
          <p className="hint" style={{ marginTop: 12 }}>
            Direct + WhatsApp share is the number to grow — every direct booking saves OTA commission.
          </p>
        </div>
      </div>

      <div className="grid two" style={{ marginTop: 16 }}>
        <div className="card">
          <h2>Today&apos;s snapshot</h2>
          <table>
            <tbody>
              <tr><td>Occupancy</td><td><strong>{k.occupancyPct}%</strong></td></tr>
              <tr><td>ADR</td><td><strong>{money(k.adr)}</strong></td></tr>
              <tr><td>RevPAR</td><td><strong>{money(k.revpar)}</strong></td></tr>
              <tr><td>Outstanding (active stays)</td><td><strong>{money(k.outstanding)}</strong></td></tr>
            </tbody>
          </table>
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
