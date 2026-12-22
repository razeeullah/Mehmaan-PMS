import Link from "next/link";
import { getSession } from "@/lib/auth";
import { getHotelState } from "@/lib/data";
import { repo } from "@/lib/db";
import { kpis, money, ownerBriefing, todayISO } from "@/lib/core";
import { computeOverbookingAlerts } from "@/lib/ota-alerts";
import { PageHeader, ReservationTable } from "@/components/server";
import { QuickCheckInButton } from "@/components/quick-checkin-modal";
import { LandingPage } from "@/components/landing-page";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const session = await getSession();
  if (!session) return <LandingPage />;
  const hotelExists = await repo.hotelById(session.hotelId);
  if (!hotelExists) return <LandingPage />;
  const { hotel, roomTypes, rooms, reservations, tasks } = await getHotelState(session.hotelId);
  const [otaDrafts, icalBlocks] = session.role !== "HOUSEKEEPING"
    ? await Promise.all([repo.otaDrafts(session.hotelId), repo.icalBlocks(session.hotelId)])
    : [[], []];
  const t = todayISO();
  const k = kpis(rooms, reservations, t);
  const overbookingAlerts = session.role !== "HOUSEKEEPING"
    ? computeOverbookingAlerts(rooms, roomTypes, reservations, otaDrafts, icalBlocks, t, 14)
    : [];
  const today = reservations.filter(
    (r) => ["confirmed", "checked_in"].includes(r.status) && r.checkIn <= t && t <= r.checkOut
  );
  const cleanCount = rooms.filter((r) => !r.maintenance && r.housekeeping === "clean").length;
  const inspectedCount = rooms.filter((r) => !r.maintenance && r.housekeeping === "inspected").length;
  const maintCount = rooms.filter((r) => r.maintenance).length;
  const openTasks = tasks.filter((x) => x.status !== "done").length;

  return (
    <>
      <PageHeader
        title={hotel.name}
        meta={`${hotel.city} · ${t} · ${session.role.replace("_", " ")}`}
        action={
          session.role !== "HOUSEKEEPING" ? (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <Link className="ghost" href="/calendar">Tape chart</Link>
              <QuickCheckInButton rooms={rooms} today={t} />
            </div>
          ) : undefined
        }
      />
      {overbookingAlerts.length > 0 && (
        <div className="error" style={{ marginBottom: 16 }}>
          <strong>Overbooking / Allotment Alert:</strong> {overbookingAlerts[0].roomTypeName} on {overbookingAlerts[0].date} ({overbookingAlerts[0].reason}).{" "}
          <Link href="/ota" style={{ textDecoration: "underline", fontWeight: 700 }}>Review in OTA Inbox →</Link>
        </div>
      )}
      <div className="grid kpis">
        <div className="card kpi">
          <small>Occupancy tonight</small>
          <strong>{k.occupancyPct}%</strong>
          <div className="bar" style={{ marginTop: 8 }}><i style={{ width: `${k.occupancyPct}%` }} /></div>
          <span>{k.occupied} of {k.totalRooms} sellable rooms</span>
        </div>
        <div className="card kpi">
          <small>Room revenue tonight</small>
          <strong>{money(k.roomRevenue)}</strong>
          <span>ADR {money(k.adr)} · RevPAR {money(k.revpar)}</span>
        </div>
        <div className="card kpi">
          <small>Arrivals / departures</small>
          <strong>{k.arrivals} / {k.departures}</strong>
          <span>Expected today ({t})</span>
        </div>
        <div className="card kpi">
          <small>Outstanding balances</small>
          <strong style={{ color: k.outstanding > 0 ? "var(--red)" : "var(--green)" }}>{money(k.outstanding)}</strong>
          <span>{k.dirty} room(s) dirty · {maintCount} maintenance</span>
        </div>
      </div>

      <div className="grid two" style={{ marginTop: 16 }}>
        <div className="card">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
            <h2 style={{ margin: 0 }}>Today at the front desk</h2>
            <Link className="mini" href="/reservations">View all →</Link>
          </div>
          <ReservationTable reservations={today} actions={session.role !== "HOUSEKEEPING"} />
        </div>

        <div style={{ display: "grid", gap: 16, alignContent: "start" }}>
          <div className="card">
            <h2>Room readiness</h2>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
              <span className="badge">{inspectedCount} Inspected</span>
              <span className="badge warn">{cleanCount} Clean</span>
              <span className="badge bad">{k.dirty} Dirty</span>
              {maintCount > 0 && <span className="badge grey">{maintCount} Maintenance</span>}
              {openTasks > 0 && <span className="badge bad">{openTasks} Open guest task(s)</span>}
            </div>
            <Link className="mini" href="/rooms">Open housekeeping board →</Link>
          </div>

          <div className="card">
            <h2>AI owner briefing</h2>
            <pre>{ownerBriefing(hotel.name, rooms, reservations, t)}</pre>
            <p className="hint" style={{ marginTop: 10 }}>
              Generated from live PMS data. In production this is sent to the owner on WhatsApp every morning.
            </p>
          </div>
        </div>
      </div>
    </>
  );
}
