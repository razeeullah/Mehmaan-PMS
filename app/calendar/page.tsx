import Link from "next/link";
import { requireSession } from "@/lib/auth";
import { getHotelState } from "@/lib/data";
import { todayISO } from "@/lib/core";
import { PageHeader } from "@/components/server";
import { TapeChart } from "@/components/tape-chart";

export const dynamic = "force-dynamic";

export default async function CalendarPage() {
  const session = await requireSession();
  const { hotel, rooms, reservations } = await getHotelState(session.hotelId);
  const t = todayISO();

  return (
    <>
      <PageHeader
        title="Tape Chart"
        meta={`${hotel.name} · 14-day room availability · Click any booking for Folio or + to book`}
        action={<Link className="ghost" href="/reservations">List view →</Link>}
      />
      <div className="card">
        <TapeChart
          rooms={rooms}
          reservations={reservations}
          today={t}
          canBook={session.role !== "HOUSEKEEPING"}
        />
      </div>
    </>
  );
}
