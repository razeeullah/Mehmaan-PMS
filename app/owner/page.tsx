import { requireSession } from "@/lib/auth";
import { getOwnerPortfolio } from "@/lib/data";
import { money, todayISO } from "@/lib/core";
import { PageHeader } from "@/components/server";
import { PropertySwitcher } from "@/components/property-switcher";

export const dynamic = "force-dynamic";

export default async function OwnerPortfolioPage() {
  const session = await requireSession(["OWNER", "MANAGER"]);
  const t = todayISO();
  const properties = await getOwnerPortfolio(session.userId, t);

  const totalRooms = properties.reduce((s, p) => s + p.totalRooms, 0);
  const totalOcc = properties.reduce((s, p) => s + p.occupied, 0);
  const totalRev = properties.reduce((s, p) => s + p.roomRevenue, 0);
  const totalDue = properties.reduce((s, p) => s + p.outstanding, 0);
  const occPct = totalRooms ? Math.round((totalOcc / totalRooms) * 100) : 0;

  return (
    <>
      <PageHeader
        title="Owner Portfolio (Multi-Property)"
        meta={`${properties.length} properties · ${t} · Tenant-isolated`}
      />
      <div className="grid kpis">
        <div className="card kpi"><small>Portfolio Occupancy</small><strong>{occPct}%</strong><span>{totalOcc} of {totalRooms} rooms</span></div>
        <div className="card kpi"><small>Combined Revenue Tonight</small><strong>{money(totalRev)}</strong><span>Across {properties.length} hotels</span></div>
        <div className="card kpi"><small>Combined Outstanding</small><strong style={{ color: totalDue > 0 ? "var(--red)" : "var(--green)" }}>{money(totalDue)}</strong><span>Active balances</span></div>
        <div className="card kpi"><small>Active Property</small><strong style={{ fontSize: 18 }}>{properties.find((p) => p.hotelId === session.hotelId)?.name || "—"}</strong><span>Switch in sidebar</span></div>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <div className="toolbar">
          <h2 style={{ margin: 0 }}>Property Breakdown</h2>
          <div style={{ width: 280 }}>
            <PropertySwitcher
              currentHotelId={session.hotelId}
              hotels={properties.map((p) => ({ hotelId: p.hotelId, hotelName: p.name, hotelCity: p.city }))}
            />
          </div>
        </div>
        <table>
          <thead>
            <tr><th>Property</th><th>City</th><th>Occupancy</th><th>Revenue Tonight</th><th>ADR</th><th>RevPAR</th><th>Arr / Dep</th><th>Outstanding</th></tr>
          </thead>
          <tbody>
            {properties.map((p) => (
              <tr key={p.hotelId}>
                <td>
                  <strong>{p.name}</strong>{" "}
                  {p.hotelId === session.hotelId && <span className="badge">Active</span>}
                </td>
                <td>{p.city}</td>
                <td>{p.occupancyPct}% ({p.occupied}/{p.totalRooms})</td>
                <td><strong>{money(p.roomRevenue)}</strong></td>
                <td>{money(p.adr)}</td>
                <td>{money(p.revpar)}</td>
                <td>{p.arrivals} / {p.departures}</td>
                <td>{p.outstanding > 0 ? <span className="badge bad">{money(p.outstanding)}</span> : <span className="badge">Settled</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
